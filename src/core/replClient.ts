import { SerialSession } from './serialSession.js';
import { ActiveReplMode, ReplExecutionResult, ReplMode } from './types.js';

export interface ReplClientOptions {
  mode?: ReplMode;
  commandTimeoutMs?: number;
  rawProbeTimeoutMs?: number;
}

export interface ReplExecOptions {
  /** Execution timeout in ms. Set to 0 for no timeout (wait until completion or signal abort). */
  timeoutMs?: number;
  signal?: AbortSignal;
  onStdout?: (chunk: string) => void;
}

const CTRL_A = '\x01';
const CTRL_B = '\x02';
const CTRL_C = '\x03';
const CTRL_D = '\x04';
const CTRL_E = '\x05';

export function toPythonStringLiteral(value: string): string {
  let out = "'";
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    const code = value.charCodeAt(i);
    if (ch === '\\') {
      out += '\\\\';
    } else if (ch === "'") {
      out += "\\'";
    } else if (ch === '\n') {
      out += '\\n';
    } else if (ch === '\r') {
      out += '\\r';
    } else if (ch === '\t') {
      out += '\\t';
    } else if (code < 0x20 || code === 0x7f) {
      out += '\\x' + code.toString(16).padStart(2, '0');
    } else {
      out += ch;
    }
  }
  out += "'";
  return out;
}

function normalizeLineEndings(text: string): string {
  return text.split('\r\n').join('\n');
}

function skipLeadingLineBreak(text: string, startIdx: number): number {
  let idx = startIdx;
  if (idx < text.length && text[idx] === '\r') {
    idx += 1;
  }
  if (idx < text.length && text[idx] === '\n') {
    idx += 1;
  }
  return idx;
}

function trimSingleTrailingNewline(text: string): string {
  if (text.endsWith('\n')) {
    return text.slice(0, -1);
  }
  return text;
}

export class AdaptiveReplClient {
  private readonly session: SerialSession;
  private mode: ReplMode;
  private detectedMode: ActiveReplMode | undefined;
  private readonly defaultTimeoutMs: number;
  private readonly rawProbeTimeoutMs: number;
  private readonly encoder = new TextEncoder();
  private sentinelSeq = 0;

  constructor(session: SerialSession, options: ReplClientOptions = {}) {
    this.session = session;
    this.mode = options.mode ?? 'auto';
    this.defaultTimeoutMs = options.commandTimeoutMs ?? 5000;
    this.rawProbeTimeoutMs = options.rawProbeTimeoutMs ?? 1200;
  }

  public getMode(): ReplMode {
    return this.mode;
  }

  public setMode(mode: ReplMode): void {
    this.mode = mode;
    if (mode === 'raw') {
      this.detectedMode = 'raw';
    } else if (mode === 'friendly') {
      this.detectedMode = 'friendly';
    } else {
      this.detectedMode = undefined;
    }
  }

  public getActiveMode(): ActiveReplMode | undefined {
    if (this.mode === 'raw') {
      return 'raw';
    }
    if (this.mode === 'friendly') {
      return 'friendly';
    }
    return this.detectedMode;
  }

  public async interrupt(): Promise<void> {
    if (this.session.isExclusive) {
      await this.session.write('\r' + CTRL_C + CTRL_C);
      return;
    }
    await this.session.runExclusive(async () => {
      await this.session.write('\r' + CTRL_C + CTRL_C);
      await this.session.waitForIdle(60, 250);
      this.session.clearBuffer();
    });
  }

  public async softReset(): Promise<void> {
    await this.session.runExclusive(async () => {
      await this.session.write('\r' + CTRL_C + CTRL_C);
      await this.session.waitForIdle(50, 200);
      this.session.clearBuffer();
      await this.session.write(CTRL_D);
      await this.session.waitForIdle(120, 600);
    });
  }

  public async exec(
    code: string,
    options: ReplExecOptions = {},
  ): Promise<ReplExecutionResult> {
    const timeoutMs = options.timeoutMs ?? this.defaultTimeoutMs;
    const { signal, onStdout } = options;

    return this.session.runExclusive(async () => {
      const effectiveMode = this.resolveTargetMode();

      if (effectiveMode === 'friendly') {
        return this.execFriendlyInternal(code, timeoutMs, signal);
      }

      if (this.mode === 'raw' || this.detectedMode === 'raw') {
        const probeTimeout =
          this.mode === 'raw'
            ? timeoutMs > 0
              ? timeoutMs
              : this.defaultTimeoutMs
            : timeoutMs > 0
              ? Math.min(timeoutMs, this.rawProbeTimeoutMs)
              : this.rawProbeTimeoutMs;
        return this.execRawInternal(code, timeoutMs, probeTimeout, signal, onStdout);
      }

      // Auto mode (first detection): attempt Raw REPL first, fall back to Friendly REPL if unsupported
      try {
        const probeTimeout =
          timeoutMs > 0 ? Math.min(timeoutMs, this.rawProbeTimeoutMs) : this.rawProbeTimeoutMs;
        const result = await this.execRawInternal(
          code,
          timeoutMs,
          probeTimeout,
          signal,
          onStdout,
        );
        this.detectedMode = 'raw';
        return result;
      } catch (err) {
        if (err instanceof RawReplUnsupportedError) {
          await this.session.write(CTRL_B + '\r' + CTRL_C + CTRL_C);
          await this.session.waitForIdle(60, 250);
          this.session.clearBuffer();
          const result = await this.execFriendlyInternal(code, timeoutMs, signal);
          // Only cache friendly mode once Friendly REPL actually responds;
          // if the device was simply busy/unresponsive, keep mode undetected.
          this.detectedMode = 'friendly';
          return result;
        }
        throw err;
      }
    });
  }

  public async runFile(
    remotePath: string,
    options: ReplExecOptions = {},
  ): Promise<ReplExecutionResult> {
    const escapedPath = toPythonStringLiteral(remotePath);
    const code = `with open(${escapedPath}, 'r') as _qpy_f:\n    exec(_qpy_f.read(), {'__name__': '__main__'})\n`;
    return this.exec(code, options);
  }

  private resolveTargetMode(): ActiveReplMode {
    if (this.mode === 'raw') {
      return 'raw';
    }
    if (this.mode === 'friendly') {
      return 'friendly';
    }
    return this.detectedMode ?? 'raw';
  }

  private async writeChunked(text: string): Promise<void> {
    const bytes = this.encoder.encode(text);
    const chunkSize = 256;
    if (bytes.length <= chunkSize) {
      await this.session.write(bytes);
      return;
    }

    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
      await this.session.write(slice);
    }
  }

  private async execRawInternal(
    code: string,
    timeoutMs: number,
    probeTimeoutMs: number,
    signal?: AbortSignal,
    onStdout?: (chunk: string) => void,
  ): Promise<ReplExecutionResult> {
    await this.session.write('\r' + CTRL_C + CTRL_C);
    await this.session.waitForIdle(50, 200);
    this.session.clearBuffer();

    await this.session.write(CTRL_A);
    try {
      await this.session.waitForCondition((buf) => {
        const idx = buf.indexOf('raw REPL;');
        if (idx === -1) {
          return false;
        }
        return buf.indexOf('>', idx) !== -1;
      }, probeTimeoutMs, 'Raw REPL banner', signal);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      throw new RawReplUnsupportedError(
        `Device on ${this.session.path} did not respond to Raw REPL (Ctrl-A). The device may be busy running a script — try interrupting (Ctrl-C) or resetting the module.`,
      );
    }

    let execCompleted = false;
    try {
      this.session.clearBuffer();
      await this.writeChunked(code);
      await this.session.write(CTRL_D);

      let streamedOffset = -1;
      const response = await this.session.waitForCondition((buf) => {
        const okIdx = buf.indexOf('OK');
        if (okIdx === -1) {
          return false;
        }
        const firstEot = buf.indexOf(CTRL_D, okIdx + 2);
        if (onStdout) {
          const stdoutStart = okIdx + 2;
          const stdoutEnd = firstEot === -1 ? buf.length : firstEot;
          if (streamedOffset < stdoutStart) {
            streamedOffset = stdoutStart;
          }
          if (stdoutEnd > streamedOffset) {
            onStdout(normalizeLineEndings(buf.slice(streamedOffset, stdoutEnd)));
            streamedOffset = stdoutEnd;
          }
        }
        if (firstEot === -1) {
          return false;
        }
        const secondEot = buf.indexOf(CTRL_D, firstEot + 1);
        if (secondEot === -1) {
          return false;
        }
        return buf.indexOf('>', secondEot + 1) !== -1;
      }, timeoutMs, 'Raw REPL execution result', signal);
      execCompleted = true;

      const okIdx = response.indexOf('OK');
      const firstEot = response.indexOf(CTRL_D, okIdx + 2);
      const secondEot = response.indexOf(CTRL_D, firstEot + 1);

      const stdout = normalizeLineEndings(response.slice(okIdx + 2, firstEot));
      const stderr = normalizeLineEndings(response.slice(firstEot + 1, secondEot));

      return {
        stdout,
        stderr,
        success: stderr.length === 0,
        modeUsed: 'raw',
      };
    } finally {
      // Return to Friendly REPL so interactive terminal stays usable,
      // and consume the Friendly REPL welcome banner while still exclusive.
      try {
        let alreadyFriendly = false;
        if (!execCompleted && this.session.isOpen) {
          this.session.clearBuffer();
          await this.session.write(CTRL_C + CTRL_C);
          try {
            const interrupted = await this.session.waitForCondition(
              (buf) => buf.includes(CTRL_D + '>') || buf.includes('>>> '),
              1000,
              'Raw REPL interrupt prompt',
            );
            alreadyFriendly = interrupted.includes('>>> ');
          } catch {
            // Best-effort interrupt before exiting Raw REPL
          }
        }
        if (!alreadyFriendly && this.session.isOpen) {
          this.session.clearBuffer();
          await this.session.write(CTRL_B);
          try {
            await this.session.waitForCondition(
              (buf) => buf.includes('>>> '),
              600,
              'Friendly REPL prompt',
            );
          } catch {
            await this.session.waitForIdle(40, 150);
          }
        }
      } catch {
        // Ignore cleanup errors if port closed
      }
      this.session.clearBuffer();
    }
  }

  private async execFriendlyInternal(
    code: string,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<ReplExecutionResult> {
    await this.session.write('\r' + CTRL_C + CTRL_C);
    await this.session.waitForIdle(50, 200);
    this.session.clearBuffer();

    this.sentinelSeq += 1;
    const id = `${Date.now().toString(36)}_${this.sentinelSeq}`;
    const beginMarker = `__QPY_B_${id}__`;
    const errMarker = `__QPY_ERR_${id}__`;
    const endMarker = `__QPY_E_${id}__`;

    // Concatenate marker strings in Python so serial echo does not match runtime markers.
    const beginExpr = `'__QPY_B_' + '${id}__'`;
    const errExpr = `'__QPY_ERR_' + '${id}__'`;
    const endExpr = `'__QPY_E_' + '${id}__'`;
    const codeLiteral = toPythonStringLiteral(code);

    // Try MicroPython Paste Mode (Ctrl-E) first
    const pasteProbeTimeout = timeoutMs > 0 ? Math.min(timeoutMs, 450) : 450;
    await this.session.write(CTRL_E);
    let pasteSupported = false;
    try {
      await this.session.waitForCondition(
        (buf) => buf.includes('paste mode') || buf.includes('=== '),
        pasteProbeTimeout,
        'Paste mode prompt',
        signal,
      );
      pasteSupported = true;
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
      pasteSupported = false;
    }

    let execCompleted = false;
    try {
      if (pasteSupported) {
        this.session.clearBuffer();
        const scriptLines = [
          `print(${beginExpr})`,
          'try:',
          `    exec(${codeLiteral}, globals())`,
          'except BaseException as _qpy_e:',
          `    print(${errExpr})`,
          '    try:',
          '        import sys',
          '        sys.print_exception(_qpy_e)',
          '    except Exception:',
          '        print(repr(_qpy_e))',
          'finally:',
          `    print(${endExpr})`,
        ];
        await this.writeChunked(scriptLines.join('\r\n') + '\r\n');
        await this.session.write(CTRL_D);

        const raw = await this.session.waitForCondition(
          (buf) => buf.includes(endMarker),
          timeoutMs,
          'Friendly Paste REPL completion',
          signal,
        );
        execCompleted = true;
        return this.parseSentinelOutput(raw, beginMarker, errMarker, endMarker);
      }

      // Fallback: single-line interactive REPL execution
      await this.session.write('\r' + CTRL_C + CTRL_C);
      await this.session.waitForIdle(50, 180);
      this.session.clearBuffer();

      const oneLine = `print(${beginExpr}); exec(${codeLiteral}, globals()); print(${endExpr})\r\n`;
      await this.writeChunked(oneLine);

      const raw = await this.session.waitForCondition((buf) => {
        if (buf.includes(endMarker)) {
          return true;
        }
        const bIdx = buf.indexOf(beginMarker);
        if (bIdx === -1) {
          return false;
        }
        const afterBegin = buf.slice(bIdx + beginMarker.length);
        return afterBegin.includes('\n>>> ') || afterBegin.includes('\r>>> ');
      }, timeoutMs, 'Friendly REPL completion', signal);
      execCompleted = true;

      if (raw.includes(endMarker)) {
        return this.parseSentinelOutput(raw, beginMarker, errMarker, endMarker);
      }

      // Exception prevented endMarker from printing; capture output before prompt
      const bIdx = raw.indexOf(beginMarker);
      const startIdx = skipLeadingLineBreak(raw, bIdx + beginMarker.length);
      let promptIdx = raw.indexOf('\r\n>>> ', startIdx);
      if (promptIdx === -1) {
        promptIdx = raw.indexOf('\n>>> ', startIdx);
      }
      const body = normalizeLineEndings(
        promptIdx === -1 ? raw.slice(startIdx) : raw.slice(startIdx, promptIdx),
      );

      const tbIdx = body.indexOf('Traceback (most recent call last):');
      if (tbIdx !== -1) {
        return {
          stdout: body.slice(0, tbIdx),
          stderr: body.slice(tbIdx).trimEnd(),
          success: false,
          modeUsed: 'friendly',
        };
      }

      return {
        stdout: '',
        stderr: body.trimEnd(),
        success: false,
        modeUsed: 'friendly',
      };
    } finally {
      if (!execCompleted && this.session.isOpen) {
        try {
          this.session.clearBuffer();
          await this.session.write('\r' + CTRL_C + CTRL_C);
          await this.session.waitForCondition(
            (buf) => buf.includes('>>> '),
            1000,
            'Friendly REPL interrupt prompt',
          );
        } catch {
          // Ignore cleanup errors
        }
        this.session.clearBuffer();
      }
    }
  }

  private parseSentinelOutput(
    raw: string,
    beginMarker: string,
    errMarker: string,
    endMarker: string,
  ): ReplExecutionResult {
    const bIdx = raw.indexOf(beginMarker);
    const startIdx =
      bIdx === -1 ? 0 : skipLeadingLineBreak(raw, bIdx + beginMarker.length);
    const eIdx = raw.indexOf(endMarker, startIdx);
    const payload = eIdx === -1 ? raw.slice(startIdx) : raw.slice(startIdx, eIdx);

    const errIdx = payload.indexOf(errMarker);
    if (errIdx !== -1) {
      const stdout = trimSingleTrailingNewline(normalizeLineEndings(payload.slice(0, errIdx)));
      const errStart = skipLeadingLineBreak(payload, errIdx + errMarker.length);
      const stderr = normalizeLineEndings(payload.slice(errStart)).trimEnd();
      return {
        stdout,
        stderr,
        success: false,
        modeUsed: 'friendly',
      };
    }

    return {
      stdout: normalizeLineEndings(payload),
      stderr: '',
      success: true,
      modeUsed: 'friendly',
    };
  }
}

class RawReplUnsupportedError extends Error {}

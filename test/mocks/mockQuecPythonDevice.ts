import { dirnameRemote, normalizeRemotePath } from '../../src/core/deviceFsClient.js';
import { SerialTransport } from '../../src/core/types.js';

export interface MockDeviceOptions {
  path?: string;
  kind?: 'repl' | 'at';
  supportsRawRepl?: boolean;
  supportsPasteMode?: boolean;
  echoFriendly?: boolean;
  ateEcho?: boolean;
  chunkEmitSize?: number;
  ctrlBDelayMs?: number;
  ctrlBBanner?: string;
}

export class MockQuecPythonDevice implements SerialTransport {
  public readonly path: string;
  public isOpen = false;
  public readonly kind: 'repl' | 'at';
  public supportsRawRepl: boolean;
  public supportsPasteMode: boolean;
  public echoFriendly: boolean;
  public ateEcho: boolean;
  public chunkEmitSize: number;
  public ctrlBDelayMs: number;
  public ctrlBBanner: string;
  public unresponsive = false;

  public readonly files = new Map<string, Uint8Array>();
  public readonly dirs = new Set<string>(['/', '/usr']);
  public readonly receivedWrites: string[] = [];

  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly errorListeners = new Set<(err: Error) => void>();
  private readonly closeListeners = new Set<() => void>();
  private readonly encoder = new TextEncoder();
  private readonly decoder = new TextDecoder();

  private mode: 'friendly' | 'raw' | 'paste' = 'friendly';
  private inputAccum = '';
  private openWritePath: string | null = null;
  private openWriteChunks: Uint8Array[] = [];
  private openReadPath: string | null = null;
  private openReadOffset = 0;
  private activeRawTimers: Array<ReturnType<typeof setTimeout>> = [];
  private rawBusy = false;

  constructor(options: MockDeviceOptions = {}) {
    this.path = options.path ?? '/dev/ttyMOCK0';
    this.kind = options.kind ?? 'repl';
    this.supportsRawRepl = options.supportsRawRepl ?? true;
    this.supportsPasteMode = options.supportsPasteMode ?? true;
    this.echoFriendly = options.echoFriendly ?? true;
    this.ateEcho = options.ateEcho ?? true;
    this.chunkEmitSize = options.chunkEmitSize ?? 0;
    this.ctrlBDelayMs = options.ctrlBDelayMs ?? 0;
    this.ctrlBBanner = options.ctrlBBanner ?? '\r\n>>> ';
  }

  public async open(): Promise<void> {
    this.isOpen = true;
  }

  public async close(): Promise<void> {
    this.cancelRawTimers();
    this.rawBusy = false;
    if (!this.isOpen) {
      return;
    }
    this.isOpen = false;
    for (const listener of this.closeListeners) {
      listener();
    }
  }

  private cancelRawTimers(): void {
    for (const t of this.activeRawTimers) {
      clearTimeout(t);
    }
    this.activeRawTimers = [];
  }

  public async write(data: string | Uint8Array): Promise<void> {
    if (!this.isOpen) {
      throw new Error(`Mock port ${this.path} is closed`);
    }
    const text = typeof data === 'string' ? data : this.decoder.decode(data);
    this.receivedWrites.push(text);

    if (this.kind === 'at') {
      this.handleAtInput(text);
    } else {
      this.handleReplInput(text);
    }
  }

  public async setSignals(): Promise<void> {
    // no-op
  }

  public onData(listener: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(listener);
    return () => {
      this.dataListeners.delete(listener);
    };
  }

  public onError(listener: (err: Error) => void): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  public onClose(listener: () => void): () => void {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  public seedFile(remotePath: string, content: string | Uint8Array): void {
    const normalized = normalizeRemotePath(remotePath);
    const parent = dirnameRemote(normalized);
    this.ensureDirParents(parent);
    const bytes = typeof content === 'string' ? this.encoder.encode(content) : content;
    this.files.set(normalized, new Uint8Array(bytes));
  }

  public emitIncoming(text: string): void {
    const bytes = this.encoder.encode(text);
    if (this.chunkEmitSize > 0 && bytes.length > this.chunkEmitSize) {
      for (let i = 0; i < bytes.length; i += this.chunkEmitSize) {
        const slice = bytes.subarray(i, Math.min(i + this.chunkEmitSize, bytes.length));
        for (const listener of this.dataListeners) {
          listener(slice);
        }
      }
      return;
    }
    for (const listener of this.dataListeners) {
      listener(bytes);
    }
  }

  private ensureDirParents(dirPath: string): void {
    const normalized = normalizeRemotePath(dirPath);
    if (normalized === '/') {
      return;
    }
    const parts = normalized.slice(1).split('/');
    let cur = '';
    for (const part of parts) {
      cur += '/' + part;
      this.dirs.add(cur);
    }
  }

  private handleAtInput(text: string): void {
    this.inputAccum += text;
    while (true) {
      const nlIdx = this.inputAccum.indexOf('\n');
      const crIdx = this.inputAccum.indexOf('\r');
      let sepIdx = -1;
      if (nlIdx !== -1 && crIdx !== -1) {
        sepIdx = Math.min(nlIdx, crIdx);
      } else {
        sepIdx = Math.max(nlIdx, crIdx);
      }
      if (sepIdx === -1) {
        break;
      }

      const cmd = this.inputAccum.slice(0, sepIdx).trim();
      let nextIdx = sepIdx + 1;
      if (this.inputAccum[sepIdx] === '\r' && this.inputAccum[nextIdx] === '\n') {
        nextIdx += 1;
      }
      this.inputAccum = this.inputAccum.slice(nextIdx);

      if (cmd.length === 0) {
        continue;
      }

      const echoPrefix = this.ateEcho ? `${cmd}\r\n` : '';
      const upper = cmd.toUpperCase();

      if (upper === 'AT') {
        this.emitIncoming(`${echoPrefix}\r\nOK\r\n`);
      } else if (upper === 'ATI') {
        this.emitIncoming(
          `${echoPrefix}Quectel\r\nEC800M\r\nRevision: EC800MCNLEAR06A01M08\r\n\r\nOK\r\n`,
        );
      } else if (upper === 'AT+CSQ') {
        this.emitIncoming(`${echoPrefix}+CSQ: 24,99\r\n\r\nOK\r\n`);
      } else if (upper === 'AT+CPIN?') {
        this.emitIncoming(`${echoPrefix}+CPIN: READY\r\n\r\nOK\r\n`);
      } else if (upper === 'AT+CEREG?') {
        this.emitIncoming(`${echoPrefix}+CEREG: 0,1\r\n\r\nOK\r\n`);
      } else if (upper === 'AT+ERR') {
        this.emitIncoming(`${echoPrefix}\r\nERROR\r\n`);
      } else if (upper === 'AT+CME_FAIL') {
        this.emitIncoming(`${echoPrefix}\r\n+CME ERROR: 100\r\n`);
      } else if (upper === 'AT+CMS_FAIL') {
        this.emitIncoming(`${echoPrefix}\r\n+CMS ERROR: 500\r\n`);
      } else if (upper === 'AT+HANG') {
        if (this.ateEcho) {
          this.emitIncoming(echoPrefix);
        }
      } else {
        this.emitIncoming(`${echoPrefix}\r\nOK\r\n`);
      }
    }
  }

  private handleReplInput(text: string): void {
    if (this.unresponsive) {
      return;
    }
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];

      if (ch === '\x03') {
        this.inputAccum = '';
        if (this.mode === 'paste') {
          this.mode = 'friendly';
          this.emitIncoming('\r\n>>> ');
        } else if (this.mode === 'raw') {
          if (this.rawBusy) {
            this.cancelRawTimers();
            this.rawBusy = false;
            this.emitIncoming(
              '\x04Traceback (most recent call last):\r\n  File "<stdin>", line 1, in <module>\r\nKeyboardInterrupt: \r\n\x04>',
            );
          } else {
            this.emitIncoming('OK\x04\x04>');
          }
        } else {
          this.emitIncoming('\r\nKeyboardInterrupt:\r\n>>> ');
        }
        continue;
      }

      if (ch === '\x01') {
        if (this.supportsRawRepl) {
          this.mode = 'raw';
          this.inputAccum = '';
          this.emitIncoming('raw REPL; CTRL-B to exit\r\n>');
        }
        continue;
      }

      if (ch === '\x02') {
        if (this.mode === 'raw') {
          this.mode = 'friendly';
          this.inputAccum = '';
          if (this.ctrlBDelayMs > 0) {
            setTimeout(() => {
              if (this.isOpen) {
                this.emitIncoming(this.ctrlBBanner);
              }
            }, this.ctrlBDelayMs);
          } else {
            this.emitIncoming(this.ctrlBBanner);
          }
        }
        continue;
      }

      if (ch === '\x05' && this.mode === 'friendly') {
        if (this.supportsPasteMode) {
          this.mode = 'paste';
          this.inputAccum = '';
          this.emitIncoming('\r\npaste mode; Ctrl-C to cancel, Ctrl-D to finish\r\n=== ');
        }
        continue;
      }

      if (ch === '\x04') {
        if (this.mode === 'raw') {
          const code = this.inputAccum;
          this.inputAccum = '';
          if (code.includes('__MOCK_SLOW_STREAM__')) {
            this.rawBusy = true;
            this.emitIncoming('OK');
            const t1 = setTimeout(() => {
              if (this.isOpen && this.rawBusy) {
                this.emitIncoming('Heartbeat 1\r\n');
              }
            }, 40);
            const t2 = setTimeout(() => {
              if (this.isOpen && this.rawBusy) {
                this.emitIncoming('Heartbeat 2\r\n');
              }
            }, 90);
            const t3 = setTimeout(() => {
              if (this.isOpen && this.rawBusy) {
                this.rawBusy = false;
                this.emitIncoming('\x04\x04>');
              }
            }, 140);
            this.activeRawTimers.push(t1, t2, t3);
            continue;
          }
          const { stdout, stderr } = this.executePython(code);
          const outWire = stdout.split('\n').join('\r\n');
          const errWire = stderr.split('\n').join('\r\n');
          this.emitIncoming(`OK${outWire}\x04${errWire}\x04>`);
          continue;
        }
        if (this.mode === 'paste') {
          const code = this.inputAccum;
          this.inputAccum = '';
          this.mode = 'friendly';
          const { stdout, stderr } = this.executeWrappedBlock(code);
          const combined = (stdout + stderr).split('\n').join('\r\n');
          this.emitIncoming(`\r\n${combined}>>> `);
          continue;
        }
        if (this.mode === 'friendly') {
          this.inputAccum = '';
          this.emitIncoming('\r\nMPY: soft reboot\r\nQuecPython\r\n>>> ');
          continue;
        }
      }

      if (this.mode === 'raw') {
        this.inputAccum += ch;
        continue;
      }

      if (this.mode === 'paste') {
        if (this.echoFriendly) {
          if (ch === '\n') {
            this.emitIncoming('\r\n=== ');
          } else if (ch !== '\r') {
            this.emitIncoming(ch);
          }
        }
        this.inputAccum += ch;
        continue;
      }

      // Friendly normal mode
      if (ch === '\r' || ch === '\n') {
        const line = this.inputAccum.trim();
        this.inputAccum = '';
        if (this.echoFriendly) {
          this.emitIncoming('\r\n');
        }
        if (line.length > 0) {
          const { stdout, stderr } = this.executeWrappedBlock(line);
          const output = (stdout + stderr).split('\n').join('\r\n');
          this.emitIncoming(`${output}>>> `);
        } else {
          this.emitIncoming('>>> ');
        }
      } else {
        if (this.echoFriendly) {
          this.emitIncoming(ch);
        }
        this.inputAccum += ch;
      }
    }
  }

  private executeWrappedBlock(block: string): { stdout: string; stderr: string } {
    // Check if the block uses our sentinel wrapper with exec('...', globals())
    const execIdx = block.indexOf('exec(');
    if (execIdx !== -1 && (block.includes('__QPY_B_') || block.includes('__QPY_E_'))) {
      const beginIdMatch = extractSentinelId(block, '__QPY_B_');
      const errIdMatch = extractSentinelId(block, '__QPY_ERR_');
      const endIdMatch = extractSentinelId(block, '__QPY_E_');

      const argStart = block.indexOf("'", execIdx);
      const innerCode = argStart !== -1 ? parsePythonSingleQuoted(block, argStart) : '';

      const res = this.executePython(innerCode);
      let stdout = '';
      let stderr = '';

      if (beginIdMatch) {
        stdout += `__QPY_B_${beginIdMatch}__\n`;
      }
      stdout += res.stdout;
      if (res.stderr.length > 0) {
        if (errIdMatch) {
          if (stdout.length > 0 && !stdout.endsWith('\n')) {
            stdout += '\n';
          }
          stdout += `__QPY_ERR_${errIdMatch}__\n`;
        }
        stderr += res.stderr;
        if (!stderr.endsWith('\n')) {
          stderr += '\n';
        }
      }
      if (endIdMatch) {
        if (block.includes('finally:') || res.stderr.length === 0) {
          if (res.stderr.length > 0 && !stderr.endsWith('\n')) {
            stderr += '\n';
          }
          stderr += `__QPY_E_${endIdMatch}__\n`;
        }
      }

      return { stdout, stderr };
    }

    return this.executePython(block);
  }

  private executePython(code: string): { stdout: string; stderr: string } {
    const trimmed = code.trim();
    if (trimmed.length === 0) {
      return { stdout: '', stderr: '' };
    }

    // 1. Intentional error / exception triggers for tests
    if (trimmed.includes('1 / 0') || trimmed.includes('1/0')) {
      return {
        stdout: '',
        stderr: 'Traceback (most recent call last):\n  File "<stdin>", line 1, in <module>\nZeroDivisionError: division by zero\n',
      };
    }
    if (trimmed.startsWith('raise ')) {
      const msg = trimmed.slice(6).trim();
      return {
        stdout: '',
        stderr: `Traceback (most recent call last):\n  File "<stdin>", line 1, in <module>\n${msg}\n`,
      };
    }
    if (trimmed.includes('syntax_error(') || trimmed === 'def bad(:') {
      return {
        stdout: '',
        stderr: 'Traceback (most recent call last):\n  File "<stdin>", line 1\nSyntaxError: invalid syntax\n',
      };
    }

    // 2. DeviceFsClient: listDir
    if (trimmed.includes('uos.listdir(_qpy_p)')) {
      const pIdx = trimmed.indexOf('_qpy_p = ');
      const qIdx = trimmed.indexOf("'", pIdx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (!this.dirs.has(target)) {
        return {
          stdout: '',
          stderr: `Traceback (most recent call last):\n  File "<stdin>", line 1, in <module>\nOSError: [Errno 2] ENOENT: ${target}\n`,
        };
      }

      const entries: Array<[string, number, number]> = [];
      const seen = new Set<string>();
      const prefix = target === '/' ? '/' : target + '/';

      for (const dir of this.dirs) {
        if (dir === target || !dir.startsWith(prefix)) {
          continue;
        }
        const rest = dir.slice(prefix.length);
        if (!rest.includes('/') && !seen.has(rest)) {
          seen.add(rest);
          entries.push([rest, 1, 0]);
        }
      }

      for (const [filePath, bytes] of this.files.entries()) {
        if (!filePath.startsWith(prefix)) {
          continue;
        }
        const rest = filePath.slice(prefix.length);
        if (!rest.includes('/') && !seen.has(rest)) {
          seen.add(rest);
          entries.push([rest, 0, bytes.byteLength]);
        }
      }

      return { stdout: JSON.stringify(entries) + '\n', stderr: '' };
    }

    // 3. DeviceFsClient: stat
    if (trimmed.includes('uos.stat(') && trimmed.includes('print(_qpy_j.dumps([')) {
      const sIdx = trimmed.indexOf('uos.stat(');
      const qIdx = trimmed.indexOf("'", sIdx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (this.dirs.has(target)) {
        return { stdout: '[1, 1, 0]\n', stderr: '' };
      }
      const f = this.files.get(target);
      if (f) {
        return { stdout: `[1, 0, ${f.byteLength}]\n`, stderr: '' };
      }
      return { stdout: '[0, 0, 0]\n', stderr: '' };
    }

    // 4. DeviceFsClient: recursive mkdir
    if (trimmed.includes('for _qpy_p in [')) {
      const arrStart = trimmed.indexOf('for _qpy_p in ') + 'for _qpy_p in '.length;
      const arrEnd = trimmed.indexOf(':', arrStart);
      const paths = JSON.parse(trimmed.slice(arrStart, arrEnd)) as string[];
      for (const p of paths) {
        this.dirs.add(normalizeRemotePath(p));
      }
      return { stdout: '', stderr: '' };
    }

    // 5. DeviceFsClient: single mkdir
    if (trimmed.includes('uos.mkdir(')) {
      const mIdx = trimmed.indexOf('uos.mkdir(');
      const qIdx = trimmed.indexOf("'", mIdx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (this.dirs.has(target) || this.files.has(target)) {
        return {
          stdout: '',
          stderr: 'Traceback (most recent call last):\nOSError: [Errno 17] EEXIST\n',
        };
      }
      this.dirs.add(target);
      return { stdout: '', stderr: '' };
    }

    // 6. DeviceFsClient: open write
    if (trimmed.includes('_qpy_wf = open(')) {
      const oIdx = trimmed.indexOf('_qpy_wf = open(');
      const qIdx = trimmed.indexOf("'", oIdx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (!this.dirs.has(dirnameRemote(target))) {
        return {
          stdout: '',
          stderr: 'Traceback (most recent call last):\nOSError: [Errno 2] ENOENT\n',
        };
      }
      this.openWritePath = target;
      this.openWriteChunks = [];
      return { stdout: '', stderr: '' };
    }

    // 7. DeviceFsClient: write chunk
    if (trimmed.startsWith('_qpy_wf.write(_qpy_b64.a2b_base64(')) {
      if (!this.openWritePath) {
        return { stdout: '', stderr: 'ValueError: I/O operation on closed file\n' };
      }
      const qIdx = trimmed.indexOf("'");
      const b64 = parsePythonSingleQuoted(trimmed, qIdx);
      this.openWriteChunks.push(new Uint8Array(Buffer.from(b64, 'base64')));
      return { stdout: '', stderr: '' };
    }

    // 8. DeviceFsClient: close write
    if (trimmed.includes('_qpy_wf.close()')) {
      if (this.openWritePath) {
        let total = 0;
        for (const c of this.openWriteChunks) {
          total += c.byteLength;
        }
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const c of this.openWriteChunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        this.files.set(this.openWritePath, merged);
        this.openWritePath = null;
        this.openWriteChunks = [];
      }
      return { stdout: '', stderr: '' };
    }

    // 9. DeviceFsClient: open read
    if (trimmed.includes('_qpy_rf = open(')) {
      const oIdx = trimmed.indexOf('_qpy_rf = open(');
      const qIdx = trimmed.indexOf("'", oIdx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (!this.files.has(target)) {
        return {
          stdout: '',
          stderr: 'Traceback (most recent call last):\nOSError: [Errno 2] ENOENT\n',
        };
      }
      this.openReadPath = target;
      this.openReadOffset = 0;
      return { stdout: '', stderr: '' };
    }

    // 10. DeviceFsClient: read chunk
    if (trimmed.startsWith('_qpy_d = _qpy_rf.read(')) {
      if (!this.openReadPath) {
        return { stdout: '', stderr: 'ValueError: I/O operation on closed file\n' };
      }
      const openParen = trimmed.indexOf('(');
      const closeParen = trimmed.indexOf(')', openParen);
      const count = Number(trimmed.slice(openParen + 1, closeParen));
      const data = this.files.get(this.openReadPath) ?? new Uint8Array(0);
      if (this.openReadOffset >= data.byteLength) {
        return { stdout: '\n', stderr: '' };
      }
      const slice = data.subarray(this.openReadOffset, Math.min(this.openReadOffset + count, data.byteLength));
      this.openReadOffset += slice.byteLength;
      return { stdout: Buffer.from(slice).toString('base64') + '\n', stderr: '' };
    }

    // 11. DeviceFsClient: close read
    if (trimmed.includes('_qpy_rf.close()')) {
      this.openReadPath = null;
      this.openReadOffset = 0;
      return { stdout: '', stderr: '' };
    }

    // 12. DeviceFsClient: remove file
    if (trimmed.includes('uos.remove(')) {
      const idx = trimmed.indexOf('uos.remove(');
      const qIdx = trimmed.indexOf("'", idx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (!this.files.has(target)) {
        return {
          stdout: '',
          stderr: 'Traceback (most recent call last):\nOSError: [Errno 2] ENOENT\n',
        };
      }
      this.files.delete(target);
      return { stdout: '', stderr: '' };
    }

    // 13. DeviceFsClient: rmdir
    if (trimmed.includes('uos.rmdir(')) {
      const idx = trimmed.indexOf('uos.rmdir(');
      const qIdx = trimmed.indexOf("'", idx);
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      if (!this.dirs.has(target)) {
        return {
          stdout: '',
          stderr: 'Traceback (most recent call last):\nOSError: [Errno 2] ENOENT\n',
        };
      }
      const prefix = target === '/' ? '/' : target + '/';
      for (const f of this.files.keys()) {
        if (f.startsWith(prefix)) {
          return {
            stdout: '',
            stderr: 'Traceback (most recent call last):\nOSError: [Errno 39] ENOTEMPTY\n',
          };
        }
      }
      for (const d of this.dirs) {
        if (d !== target && d.startsWith(prefix)) {
          return {
            stdout: '',
            stderr: 'Traceback (most recent call last):\nOSError: [Errno 39] ENOTEMPTY\n',
          };
        }
      }
      this.dirs.delete(target);
      return { stdout: '', stderr: '' };
    }

    // 14. DeviceFsClient: rename
    if (trimmed.includes('uos.rename(')) {
      const idx = trimmed.indexOf('uos.rename(');
      const q1 = trimmed.indexOf("'", idx);
      const oldPath = normalizeRemotePath(parsePythonSingleQuoted(trimmed, q1));
      const comma = trimmed.indexOf(',', q1);
      const q2 = trimmed.indexOf("'", comma);
      const newPath = normalizeRemotePath(parsePythonSingleQuoted(trimmed, q2));

      if (this.files.has(oldPath)) {
        const content = this.files.get(oldPath)!;
        this.files.delete(oldPath);
        this.files.set(newPath, content);
        return { stdout: '', stderr: '' };
      }
      if (this.dirs.has(oldPath)) {
        const oldPrefix = oldPath + '/';
        const newPrefix = newPath + '/';
        for (const d of Array.from(this.dirs)) {
          if (d === oldPath || d.startsWith(oldPrefix)) {
            this.dirs.delete(d);
            this.dirs.add(newPath + d.slice(oldPath.length));
          }
        }
        for (const [f, content] of Array.from(this.files.entries())) {
          if (f.startsWith(oldPrefix)) {
            this.files.delete(f);
            this.files.set(newPrefix + f.slice(oldPrefix.length), content);
          }
        }
        return { stdout: '', stderr: '' };
      }
      return {
        stdout: '',
        stderr: 'Traceback (most recent call last):\nOSError: [Errno 2] ENOENT\n',
      };
    }

    // 15. runFile simulation: with open('...', 'r') as _qpy_f:
    if (trimmed.includes('with open(') && trimmed.includes('exec(_qpy_f.read()')) {
      const qIdx = trimmed.indexOf("'");
      const target = normalizeRemotePath(parsePythonSingleQuoted(trimmed, qIdx));
      const bytes = this.files.get(target);
      if (!bytes) {
        return {
          stdout: '',
          stderr: `Traceback (most recent call last):\nOSError: [Errno 2] ENOENT: ${target}\n`,
        };
      }
      return this.executePython(this.decoder.decode(bytes));
    }

    // 16. Basic multi-line print statements for REPL tests
    const lines = trimmed.split('\n');
    let stdout = '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line.length === 0) {
        continue;
      }
      if (line.startsWith('print(') && line.endsWith(')')) {
        const inner = line.slice('print('.length, -1).trim();
        if (
          (inner.startsWith("'") && inner.endsWith("'")) ||
          (inner.startsWith('"') && inner.endsWith('"'))
        ) {
          stdout += parsePythonSingleQuoted(inner, 0) + '\n';
        } else if (inner === '1 + 1' || inner === '1+1') {
          stdout += '2\n';
        } else {
          stdout += inner + '\n';
        }
      }
    }
    return { stdout, stderr: '' };
  }
}

function extractSentinelId(block: string, prefix: string): string | undefined {
  // Looks for `'__QPY_B_' + '<id>__'`
  const markerPart = `'${prefix}' + '`;
  const idx = block.indexOf(markerPart);
  if (idx === -1) {
    return undefined;
  }
  const start = idx + markerPart.length;
  const end = block.indexOf("__'", start);
  if (end === -1) {
    return undefined;
  }
  return block.slice(start, end);
}

function parsePythonSingleQuoted(text: string, openQuoteIndex: number): string {
  const quoteChar = text[openQuoteIndex];
  let out = '';
  let i = openQuoteIndex + 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === quoteChar) {
      return out;
    }
    if (ch === '\\' && i + 1 < text.length) {
      const next = text[i + 1];
      if (next === 'n') {
        out += '\n';
        i += 2;
      } else if (next === 'r') {
        out += '\r';
        i += 2;
      } else if (next === 't') {
        out += '\t';
        i += 2;
      } else if (next === '\\') {
        out += '\\';
        i += 2;
      } else if (next === "'") {
        out += "'";
        i += 2;
      } else if (next === '"') {
        out += '"';
        i += 2;
      } else if (next === 'x' && i + 3 < text.length) {
        const hex = text.slice(i + 2, i + 4);
        const parsed = Number.parseInt(hex, 16);
        out += Number.isNaN(parsed) ? next : String.fromCharCode(parsed);
        i += 4;
      } else {
        out += next;
        i += 2;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { AtClient } from '../../core/atClient.js';
import { DeviceFsClient, normalizeRemotePath } from '../../core/deviceFsClient.js';
import { classifyAndSortPorts } from '../../core/quectelUsb.js';
import { AdaptiveReplClient } from '../../core/replClient.js';
import { NodeSerialTransport } from '../../core/transport/nodeSerialTransport.js';
import { SerialPortInfo } from '../../core/types.js';
import { ConnectionManager } from '../connectionManager.js';
import { DeviceFsTreeProvider } from '../views/deviceFsTreeProvider.js';

export const DEFAULT_RUN_PYTHON_TIMEOUT_MS = 15_000;
export const MAX_READ_FILE_BYTES = 256 * 1024;
export const MAX_OUTPUT_CHARS = 65_536;

export interface QuecPythonToolDeps {
  connectionManager: ConnectionManager;
  deviceFsProvider: Pick<DeviceFsTreeProvider, 'refresh'>;
  outputChannel: Pick<vscode.OutputChannel, 'append' | 'appendLine'>;
  listPorts?: () => Promise<SerialPortInfo[]>;
}

export interface ManageConnectionInput {
  action: 'connect' | 'disconnect';
  role: 'repl' | 'at';
  port_path?: string;
  baud_rate?: number;
}

export interface RunPythonInput {
  code?: string;
  remote_path?: string;
  timeout_ms?: number;
}

export interface ControlReplInput {
  action: 'interrupt' | 'soft_reset';
}

export interface ListFilesInput {
  remote_path?: string;
}

export interface ReadFileInput {
  remote_path: string;
}

export interface WriteFileInput {
  remote_path: string;
  content?: string;
  local_path?: string;
  create_parents?: boolean;
}

export interface ManageFsInput {
  action: 'mkdir' | 'rename';
  remote_path: string;
  new_path?: string;
  recursive?: boolean;
}

export interface DeleteEntryInput {
  remote_path: string;
  recursive?: boolean;
}

export interface SendAtInput {
  command: string;
  timeout_ms?: number;
}

function jsonResult(payload: unknown): vscode.LanguageModelToolResult {
  return new vscode.LanguageModelToolResult([
    new vscode.LanguageModelTextPart(JSON.stringify(payload, null, 2)),
  ]);
}

function truncateText(text: string, maxChars = MAX_OUTPUT_CHARS): { text: string; truncated: boolean } {
  if (text.length <= maxChars) {
    return { text, truncated: false };
  }
  const omitted = text.length - maxChars;
  return {
    text: `${text.slice(0, maxChars)}\n... [truncated ${omitted} characters]`,
    truncated: true,
  };
}

function isLikelyBinary(bytes: Uint8Array): boolean {
  const checkLen = Math.min(bytes.byteLength, 512);
  for (let i = 0; i < checkLen; i += 1) {
    if (bytes[i] === 0) {
      return true;
    }
  }
  return false;
}

function linkCancellationToken(token: vscode.CancellationToken): {
  signal: AbortSignal;
  dispose: () => void;
} {
  const controller = new AbortController();
  if (token.isCancellationRequested) {
    controller.abort();
  }
  const sub = token.onCancellationRequested(() => {
    controller.abort();
  });
  return {
    signal: controller.signal,
    dispose: () => sub.dispose(),
  };
}

function requireReplClient(cm: ConnectionManager): AdaptiveReplClient {
  const client = cm.getReplClient();
  if (!cm.isReplConnected || !client) {
    throw new Error(
      'No QuecPython REPL port is connected. Call quecpython_list_ports to inspect available serial ports and quecpython_manage_connection (action: "connect", role: "repl") to connect first.',
    );
  }
  return client;
}

function requireFsClient(cm: ConnectionManager): DeviceFsClient {
  const client = cm.getFsClient();
  if (!cm.isReplConnected || !client) {
    throw new Error(
      'No QuecPython REPL port is connected. Device file system operations require an active REPL connection. Call quecpython_list_ports and quecpython_manage_connection (action: "connect", role: "repl") first.',
    );
  }
  return client;
}

function requireAtClient(cm: ConnectionManager): AtClient {
  const client = cm.getAtClient();
  if (!cm.isAtConnected || !client) {
    throw new Error(
      'No QuecPython AT port is connected. Call quecpython_list_ports to inspect available serial ports and quecpython_manage_connection (action: "connect", role: "at") to connect first.',
    );
  }
  return client;
}

function validateTimeoutMs(timeoutMs: number | undefined, fallback: number): number {
  if (timeoutMs === undefined) {
    return fallback;
  }
  if (typeof timeoutMs !== 'number' || !Number.isFinite(timeoutMs) || timeoutMs < 0) {
    throw new Error('timeout_ms must be a non-negative number (use 0 for no timeout).');
  }
  return timeoutMs;
}

function formatCodeFence(content: string, language = ''): string {
  const preview =
    content.length > 1200
      ? `${content.slice(0, 1200)}\n${vscode.l10n.t('... ({0} more chars)', content.length - 1200)}`
      : content;
  const fence = preview.includes('```') ? '~~~~' : '```';
  return `${fence}${language}\n${preview}\n${fence}`;
}

class ListPortsTool implements vscode.LanguageModelTool<Record<string, never>> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(): vscode.PreparedToolInvocation {
    return {
      invocationMessage: vscode.l10n.t('Listing QuecPython serial ports and connection status'),
    };
  }

  public async invoke(): Promise<vscode.LanguageModelToolResult> {
    const listPorts = this.deps.listPorts ?? (() => NodeSerialTransport.listPorts());
    const rawPorts = await listPorts();
    const classified = classifyAndSortPorts(rawPorts);
    const cm = this.deps.connectionManager;

    return jsonResult({
      connection: {
        repl: {
          connected: cm.isReplConnected,
          portPath: cm.getReplPortPath() ?? null,
          baudRate: cm.getReplBaudRate() ?? null,
          activeMode: cm.getReplClient()?.getActiveMode() ?? null,
          lastPortPath: cm.getLastReplPort() ?? null,
        },
        at: {
          connected: cm.isAtConnected,
          portPath: cm.getAtPortPath() ?? null,
          baudRate: cm.getAtBaudRate() ?? null,
          lastPortPath: cm.getLastAtPort() ?? null,
        },
      },
      ports: classified.map((p) => ({
        path: p.info.path,
        isQuectel: p.isQuectel,
        isKnownUsbUart: p.isKnownUsbUart,
        vendorName: p.vendorName ?? null,
        moduleName: p.moduleName ?? null,
        interfaceNumber: p.interfaceNumber ?? null,
        roleHint: p.roleHint,
        roleConfidence: p.roleConfidence,
        roleLabel: p.roleLabel,
        serialNumber: p.info.serialNumber ?? null,
        manufacturer: p.info.manufacturer ?? null,
      })),
    });
  }
}

class ManageConnectionTool implements vscode.LanguageModelTool<ManageConnectionInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<ManageConnectionInput>,
  ): vscode.PreparedToolInvocation {
    const { action, role, port_path: portPath, baud_rate: baudRate } = options.input;
    const roleLabel = role === 'at' ? 'AT' : 'REPL';

    if (action === 'connect') {
      const target = portPath ?? vscode.l10n.t('(unspecified port)');
      return {
        invocationMessage: vscode.l10n.t('Connecting QuecPython {0} port {1}', roleLabel, target),
        confirmationMessages: {
          title: vscode.l10n.t('Connect QuecPython {0} Port', roleLabel),
          message: new vscode.MarkdownString(
            baudRate !== undefined
              ? vscode.l10n.t(
                  'Connect QuecPython **{0}** serial port `{1}` at {2} baud?',
                  roleLabel,
                  target,
                  baudRate,
                )
              : vscode.l10n.t(
                  'Connect QuecPython **{0}** serial port `{1}`?',
                  roleLabel,
                  target,
                ),
          ),
        },
      };
    }

    const currentPort =
      role === 'at'
        ? this.deps.connectionManager.getAtPortPath()
        : this.deps.connectionManager.getReplPortPath();
    return {
      invocationMessage: vscode.l10n.t('Disconnecting QuecPython {0} port', roleLabel),
      confirmationMessages: {
        title: vscode.l10n.t('Disconnect QuecPython {0} Port', roleLabel),
        message: new vscode.MarkdownString(
          currentPort
            ? vscode.l10n.t(
                'Disconnect QuecPython **{0}** serial port (`{1}`)?',
                roleLabel,
                currentPort,
              )
            : vscode.l10n.t('Disconnect QuecPython **{0}** serial port?', roleLabel),
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ManageConnectionInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const { action, role, port_path: portPath, baud_rate: baudRate } = options.input;
    const cm = this.deps.connectionManager;

    if (action !== 'connect' && action !== 'disconnect') {
      throw new Error(`Invalid action "${String(action)}". Expected "connect" or "disconnect".`);
    }
    if (role !== 'repl' && role !== 'at') {
      throw new Error(`Invalid role "${String(role)}". Expected "repl" or "at".`);
    }

    if (action === 'connect') {
      const trimmedPort = portPath?.trim();
      if (!trimmedPort) {
        throw new Error(
          'port_path is required when action is "connect". Call quecpython_list_ports first to inspect available ports.',
        );
      }
      if (baudRate !== undefined && (typeof baudRate !== 'number' || !Number.isFinite(baudRate) || baudRate <= 0)) {
        throw new Error('baud_rate must be a positive number.');
      }

      if (role === 'repl') {
        await cm.connectRepl(trimmedPort, baudRate);
        return jsonResult({
          action: 'connect',
          role: 'repl',
          connected: cm.isReplConnected,
          portPath: cm.getReplPortPath() ?? trimmedPort,
          baudRate: cm.getReplBaudRate() ?? baudRate ?? cm.getSettings().baudRate,
        });
      }

      await cm.connectAt(trimmedPort, baudRate);
      return jsonResult({
        action: 'connect',
        role: 'at',
        connected: cm.isAtConnected,
        portPath: cm.getAtPortPath() ?? trimmedPort,
        baudRate: cm.getAtBaudRate() ?? baudRate ?? cm.getSettings().atBaudRate,
      });
    }

    if (role === 'repl') {
      await cm.disconnectRepl();
    } else {
      await cm.disconnectAt();
    }

    return jsonResult({
      action: 'disconnect',
      role,
      connected: false,
    });
  }
}

class RunPythonTool implements vscode.LanguageModelTool<RunPythonInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<RunPythonInput>,
  ): vscode.PreparedToolInvocation {
    const { code, remote_path: remotePath, timeout_ms: timeoutMs } = options.input;
    const timeoutLabel =
      timeoutMs === 0
        ? vscode.l10n.t('no timeout')
        : vscode.l10n.t('timeout: {0}ms', timeoutMs ?? DEFAULT_RUN_PYTHON_TIMEOUT_MS);

    if (remotePath && !code) {
      const normalized = normalizeRemotePath(remotePath);
      return {
        invocationMessage: vscode.l10n.t('Running {0} on QuecPython device', normalized),
        confirmationMessages: {
          title: vscode.l10n.t('Run Python File on QuecPython Device'),
          message: new vscode.MarkdownString(
            vscode.l10n.t(
              'Run `{0}` on the connected QuecPython device ({1})?',
              normalized,
              timeoutLabel,
            ),
          ),
        },
      };
    }

    return {
      invocationMessage: vscode.l10n.t('Running Python code on QuecPython device'),
      confirmationMessages: {
        title: vscode.l10n.t('Run Python Code on QuecPython Device'),
        message: new vscode.MarkdownString(
          `${vscode.l10n.t('Execute the following Python code on the connected QuecPython device ({0})?', timeoutLabel)}\n\n${formatCodeFence(code ?? '', 'python')}`,
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<RunPythonInput>,
    token: vscode.CancellationToken,
  ): Promise<vscode.LanguageModelToolResult> {
    const client = requireReplClient(this.deps.connectionManager);
    const { code, remote_path: remotePath, timeout_ms: rawTimeoutMs } = options.input;

    const hasCode = typeof code === 'string' && code.length > 0;
    const hasRemotePath = typeof remotePath === 'string' && remotePath.trim().length > 0;

    if (hasCode === hasRemotePath) {
      throw new Error('Provide exactly one of "code" or "remote_path" (not both, not neither).');
    }

    const timeoutMs = validateTimeoutMs(rawTimeoutMs, DEFAULT_RUN_PYTHON_TIMEOUT_MS);
    const label = hasRemotePath ? normalizeRemotePath(remotePath!) : '<inline code>';
    const { signal, dispose } = linkCancellationToken(token);

    let streamedStdout = '';
    this.deps.outputChannel.appendLine(`--- [Agent] ${label} ---`);

    try {
      const execOptions = {
        timeoutMs,
        signal,
        onStdout: (chunk: string) => {
          streamedStdout += chunk;
          this.deps.outputChannel.append(chunk);
        },
      };

      const result = hasRemotePath
        ? await client.runFile(normalizeRemotePath(remotePath!), execOptions)
        : await client.exec(code!, execOptions);

      if (streamedStdout.length === 0 && result.stdout.length > 0) {
        this.deps.outputChannel.appendLine(
          result.stdout.endsWith('\n') ? result.stdout.slice(0, -1) : result.stdout,
        );
      } else if (streamedStdout.length > 0 && !streamedStdout.endsWith('\n')) {
        this.deps.outputChannel.append('\n');
      }
      if (result.stderr.length > 0) {
        this.deps.outputChannel.appendLine('[stderr]');
        this.deps.outputChannel.appendLine(
          result.stderr.endsWith('\n') ? result.stderr.slice(0, -1) : result.stderr,
        );
      }

      const stdout = truncateText(result.stdout);
      const stderr = truncateText(result.stderr);

      return jsonResult({
        success: result.success,
        modeUsed: result.modeUsed,
        stdout: stdout.text,
        stderr: stderr.text,
        truncated: stdout.truncated || stderr.truncated,
      });
    } catch (err) {
      const partial = truncateText(streamedStdout);
      if (err instanceof Error && err.name === 'AbortError') {
        this.deps.outputChannel.appendLine('\n[Agent execution cancelled]');
        return jsonResult({
          success: false,
          cancelled: true,
          message: 'Execution was cancelled and Ctrl-C was sent to interrupt the device.',
          partialStdout: partial.text,
          truncated: partial.truncated,
        });
      }
      if (err instanceof Error && err.message.startsWith('Timed out')) {
        this.deps.outputChannel.appendLine(`\n[Agent execution timed out after ${timeoutMs}ms]`);
        return jsonResult({
          success: false,
          timedOut: true,
          timeoutMs,
          message: `${err.message}. Ctrl-C was sent to interrupt the device. Increase timeout_ms (or pass 0 for no timeout) if the script is expected to run longer.`,
          partialStdout: partial.text,
          truncated: partial.truncated,
        });
      }
      throw err;
    } finally {
      dispose();
    }
  }
}

class ControlReplTool implements vscode.LanguageModelTool<ControlReplInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<ControlReplInput>,
  ): vscode.PreparedToolInvocation {
    const { action } = options.input;
    if (action === 'soft_reset') {
      return {
        invocationMessage: vscode.l10n.t('Soft-resetting QuecPython device (Ctrl-D)'),
        confirmationMessages: {
          title: vscode.l10n.t('Soft Reset QuecPython Device'),
          message: new vscode.MarkdownString(
            vscode.l10n.t(
              'Send **Ctrl-D** to soft-reset the connected QuecPython device? Running code and volatile state will be reset.',
            ),
          ),
        },
      };
    }

    return {
      invocationMessage: vscode.l10n.t('Interrupting running QuecPython code (Ctrl-C)'),
      confirmationMessages: {
        title: vscode.l10n.t('Interrupt QuecPython REPL'),
        message: new vscode.MarkdownString(
          vscode.l10n.t(
            'Send **Ctrl-C** to interrupt any currently running code on the QuecPython device?',
          ),
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ControlReplInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const client = requireReplClient(this.deps.connectionManager);
    const { action } = options.input;

    if (action === 'interrupt') {
      await client.interrupt();
      return jsonResult({ action: 'interrupt', success: true });
    }
    if (action === 'soft_reset') {
      await client.softReset();
      return jsonResult({ action: 'soft_reset', success: true });
    }
    throw new Error(`Invalid action "${String(action)}". Expected "interrupt" or "soft_reset".`);
  }
}

class ListFilesTool implements vscode.LanguageModelTool<ListFilesInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<ListFilesInput>,
  ): vscode.PreparedToolInvocation {
    const target = normalizeRemotePath(options.input.remote_path ?? '/usr');
    return {
      invocationMessage: vscode.l10n.t('Listing QuecPython device directory {0}', target),
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ListFilesInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const fsClient = requireFsClient(this.deps.connectionManager);
    const target = normalizeRemotePath(options.input.remote_path ?? '/usr');
    const entries = await fsClient.listDir(target);

    return jsonResult({
      path: target,
      entries,
    });
  }
}

class ReadFileTool implements vscode.LanguageModelTool<ReadFileInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<ReadFileInput>,
  ): vscode.PreparedToolInvocation {
    const target = normalizeRemotePath(options.input.remote_path);
    return {
      invocationMessage: vscode.l10n.t('Reading QuecPython device file {0}', target),
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ReadFileInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const fsClient = requireFsClient(this.deps.connectionManager);
    const target = normalizeRemotePath(options.input.remote_path);

    const info = await fsClient.stat(target);
    if (!info) {
      throw new Error(`Remote file not found: ${target}`);
    }
    if (info.type === 'directory') {
      throw new Error(
        `Cannot read directory "${target}" as a file. Use quecpython_list_files instead.`,
      );
    }
    if (info.size > MAX_READ_FILE_BYTES) {
      throw new Error(
        `Remote file "${target}" is ${info.size} bytes, which exceeds the ${MAX_READ_FILE_BYTES} byte limit for agent reads.`,
      );
    }

    const bytes = await fsClient.readFile(target, {
      chunkSize: this.deps.connectionManager.getSettings().transferChunkSize,
    });

    if (isLikelyBinary(bytes)) {
      throw new Error(
        `Remote file "${target}" appears to be binary (${bytes.byteLength} bytes) and cannot be returned as UTF-8 text.`,
      );
    }

    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    const truncated = truncateText(decoded);

    return jsonResult({
      path: target,
      size: bytes.byteLength,
      truncated: truncated.truncated,
      content: truncated.text,
    });
  }
}

class WriteFileTool implements vscode.LanguageModelTool<WriteFileInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<WriteFileInput>,
  ): vscode.PreparedToolInvocation {
    const { remote_path: remotePath, content, local_path: localPath } = options.input;
    const target = normalizeRemotePath(remotePath);

    if (localPath && content === undefined) {
      return {
        invocationMessage: vscode.l10n.t('Uploading {0} to {1}', localPath, target),
        confirmationMessages: {
          title: vscode.l10n.t('Upload File to QuecPython Device'),
          message: new vscode.MarkdownString(
            vscode.l10n.t(
              'Upload local file `{0}` to device path `{1}`? Existing file at destination will be overwritten.',
              localPath,
              target,
            ),
          ),
        },
      };
    }

    const byteCount = content !== undefined ? Buffer.byteLength(content, 'utf8') : 0;
    return {
      invocationMessage: vscode.l10n.t('Writing {0} on QuecPython device', target),
      confirmationMessages: {
        title: vscode.l10n.t('Write File to QuecPython Device'),
        message: new vscode.MarkdownString(
          `${vscode.l10n.t('Write **{0} bytes** to device path `{1}`? Existing file at destination will be overwritten.', byteCount, target)}\n\n${formatCodeFence(content ?? '')}`,
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<WriteFileInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const fsClient = requireFsClient(this.deps.connectionManager);
    const {
      remote_path: remotePath,
      content,
      local_path: localPath,
      create_parents: createParents = true,
    } = options.input;

    const hasContent = typeof content === 'string';
    const hasLocalPath = typeof localPath === 'string' && localPath.trim().length > 0;
    if (hasContent === hasLocalPath) {
      throw new Error('Provide exactly one of "content" or "local_path" (not both, not neither).');
    }

    const normalizedRemote = normalizeRemotePath(remotePath);
    let bytes: Uint8Array;
    if (hasLocalPath) {
      const trimmedLocal = localPath!.trim();
      if (!path.isAbsolute(trimmedLocal)) {
        throw new Error(`local_path must be an absolute path: "${trimmedLocal}"`);
      }
      bytes = new Uint8Array(await fs.readFile(trimmedLocal));
    } else {
      bytes = new TextEncoder().encode(content!);
    }

    await fsClient.writeFile(normalizedRemote, bytes, {
      chunkSize: this.deps.connectionManager.getSettings().transferChunkSize,
      createParents,
    });
    this.deps.deviceFsProvider.refresh();

    return jsonResult({
      path: normalizedRemote,
      bytesWritten: bytes.byteLength,
      source: hasLocalPath ? localPath!.trim() : 'inline',
    });
  }
}

class ManageFsTool implements vscode.LanguageModelTool<ManageFsInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<ManageFsInput>,
  ): vscode.PreparedToolInvocation {
    const { action, remote_path: remotePath, new_path: newPath } = options.input;
    const normalizedPath = normalizeRemotePath(remotePath);

    if (action === 'rename') {
      const normalizedNew = newPath ? normalizeRemotePath(newPath) : vscode.l10n.t('(unspecified)');
      return {
        invocationMessage: vscode.l10n.t('Renaming {0} to {1}', normalizedPath, normalizedNew),
        confirmationMessages: {
          title: vscode.l10n.t('Rename Entry on QuecPython Device'),
          message: new vscode.MarkdownString(
            vscode.l10n.t(
              'Rename `{0}` to `{1}` on the QuecPython device?',
              normalizedPath,
              normalizedNew,
            ),
          ),
        },
      };
    }

    return {
      invocationMessage: vscode.l10n.t(
        'Creating directory {0} on QuecPython device',
        normalizedPath,
      ),
      confirmationMessages: {
        title: vscode.l10n.t('Create Directory on QuecPython Device'),
        message: new vscode.MarkdownString(
          vscode.l10n.t('Create directory `{0}` on the QuecPython device?', normalizedPath),
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<ManageFsInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const fsClient = requireFsClient(this.deps.connectionManager);
    const { action, remote_path: remotePath, new_path: newPath, recursive = true } = options.input;
    const normalizedPath = normalizeRemotePath(remotePath);

    if (action === 'mkdir') {
      await fsClient.mkdir(normalizedPath, recursive);
      this.deps.deviceFsProvider.refresh();
      return jsonResult({
        action: 'mkdir',
        path: normalizedPath,
        recursive,
      });
    }

    if (action === 'rename') {
      if (!newPath || newPath.trim().length === 0) {
        throw new Error('new_path is required when action is "rename".');
      }
      const normalizedNew = normalizeRemotePath(newPath);
      await fsClient.rename(normalizedPath, normalizedNew);
      this.deps.deviceFsProvider.refresh();
      return jsonResult({
        action: 'rename',
        oldPath: normalizedPath,
        newPath: normalizedNew,
      });
    }

    throw new Error(`Invalid action "${String(action)}". Expected "mkdir" or "rename".`);
  }
}

class DeleteEntryTool implements vscode.LanguageModelTool<DeleteEntryInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<DeleteEntryInput>,
  ): vscode.PreparedToolInvocation {
    const normalizedPath = normalizeRemotePath(options.input.remote_path);
    const recursive = options.input.recursive === true;
    return {
      invocationMessage: vscode.l10n.t('Deleting {0} on QuecPython device', normalizedPath),
      confirmationMessages: {
        title: vscode.l10n.t('Delete Entry on QuecPython Device'),
        message: new vscode.MarkdownString(
          recursive
            ? vscode.l10n.t(
                'Permanently delete `{0}` **recursively (including all contents)** on the QuecPython device?',
                normalizedPath,
              )
            : vscode.l10n.t(
                'Permanently delete `{0}` on the QuecPython device?',
                normalizedPath,
              ),
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<DeleteEntryInput>,
  ): Promise<vscode.LanguageModelToolResult> {
    const fsClient = requireFsClient(this.deps.connectionManager);
    const normalizedPath = normalizeRemotePath(options.input.remote_path);
    const recursive = options.input.recursive === true;

    if (normalizedPath === '/') {
      throw new Error('Cannot delete root directory "/".');
    }

    const info = await fsClient.stat(normalizedPath);
    if (!info) {
      throw new Error(`Remote path not found: ${normalizedPath}`);
    }

    if (info.type === 'directory') {
      await fsClient.removeDir(normalizedPath, recursive);
    } else {
      await fsClient.removeFile(normalizedPath);
    }
    this.deps.deviceFsProvider.refresh();

    return jsonResult({
      deleted: normalizedPath,
      type: info.type,
      recursive: info.type === 'directory' ? recursive : false,
    });
  }
}

class SendAtTool implements vscode.LanguageModelTool<SendAtInput> {
  constructor(private readonly deps: QuecPythonToolDeps) {}

  public prepareInvocation(
    options: vscode.LanguageModelToolInvocationPrepareOptions<SendAtInput>,
  ): vscode.PreparedToolInvocation {
    const command = options.input.command.trim();
    return {
      invocationMessage: vscode.l10n.t('Sending AT command: {0}', command),
      confirmationMessages: {
        title: vscode.l10n.t('Send AT Command to Quectel Module'),
        message: new vscode.MarkdownString(
          `${vscode.l10n.t('Send the following AT command to the connected Quectel module?')}\n\n${formatCodeFence(command)}`,
        ),
      },
    };
  }

  public async invoke(
    options: vscode.LanguageModelToolInvocationOptions<SendAtInput>,
    token: vscode.CancellationToken,
  ): Promise<vscode.LanguageModelToolResult> {
    const atClient = requireAtClient(this.deps.connectionManager);
    const command = options.input.command.trim();
    if (command.length === 0) {
      throw new Error('AT command must be a non-empty string.');
    }

    const defaultTimeout = this.deps.connectionManager.getSettings().commandTimeoutMs;
    const timeoutMs = validateTimeoutMs(options.input.timeout_ms, defaultTimeout);
    const { signal, dispose } = linkCancellationToken(token);

    try {
      const res = await atClient.sendCommand(command, timeoutMs, signal);
      return jsonResult({
        command: res.command,
        status: res.status,
        lines: res.lines,
        errorCode: res.errorCode ?? null,
      });
    } finally {
      dispose();
    }
  }
}

export function registerLanguageModelTools(
  context: vscode.ExtensionContext,
  deps: QuecPythonToolDeps,
): void {
  if (typeof vscode.lm?.registerTool !== 'function') {
    return;
  }

  context.subscriptions.push(
    vscode.lm.registerTool('quecpython_list_ports', new ListPortsTool(deps)),
    vscode.lm.registerTool('quecpython_manage_connection', new ManageConnectionTool(deps)),
    vscode.lm.registerTool('quecpython_run_python', new RunPythonTool(deps)),
    vscode.lm.registerTool('quecpython_control_repl', new ControlReplTool(deps)),
    vscode.lm.registerTool('quecpython_list_files', new ListFilesTool(deps)),
    vscode.lm.registerTool('quecpython_read_file', new ReadFileTool(deps)),
    vscode.lm.registerTool('quecpython_write_file', new WriteFileTool(deps)),
    vscode.lm.registerTool('quecpython_manage_fs', new ManageFsTool(deps)),
    vscode.lm.registerTool('quecpython_delete_entry', new DeleteEntryTool(deps)),
    vscode.lm.registerTool('quecpython_send_at', new SendAtTool(deps)),
  );
}

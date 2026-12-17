import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const registeredTools = new Map<string, { prepareInvocation?: Function; invoke: Function }>();

vi.mock('vscode', () => {
  class MockMarkdownString {
    public readonly value: string;
    constructor(value = '') {
      this.value = value;
    }
  }

  class MockLanguageModelTextPart {
    public readonly value: string;
    constructor(value: string) {
      this.value = value;
    }
  }

  class MockLanguageModelToolResult {
    public readonly content: MockLanguageModelTextPart[];
    constructor(content: MockLanguageModelTextPart[]) {
      this.content = content;
    }
  }

  const formatL10n = (message: string, ...args: unknown[]): string => {
    let result = message;
    for (let i = 0; i < args.length; i += 1) {
      result = result.split(`{${i}}`).join(String(args[i]));
    }
    return result;
  };

  return {
    MarkdownString: MockMarkdownString,
    LanguageModelTextPart: MockLanguageModelTextPart,
    LanguageModelToolResult: MockLanguageModelToolResult,
    l10n: {
      t: formatL10n,
    },
    lm: {
      registerTool: vi.fn((name: string, tool: { prepareInvocation?: Function; invoke: Function }) => {
        registeredTools.set(name, tool);
        return { dispose: vi.fn() };
      }),
    },
  };
});

import * as vscode from 'vscode';
import type { AtClient } from '../../src/core/atClient.js';
import type { DeviceFsClient } from '../../src/core/deviceFsClient.js';
import type { AdaptiveReplClient, ReplExecOptions } from '../../src/core/replClient.js';
import type { SerialPortInfo } from '../../src/core/types.js';
import type { ConnectionManager } from '../../src/vscode/connectionManager.js';
import {
  DEFAULT_RUN_PYTHON_TIMEOUT_MS,
  MAX_READ_FILE_BYTES,
  registerLanguageModelTools,
} from '../../src/vscode/tools/languageModelTools.js';

function createCancellationToken() {
  const listeners = new Set<(e: unknown) => unknown>();
  let cancelled = false;
  const token: vscode.CancellationToken = {
    get isCancellationRequested() {
      return cancelled;
    },
    onCancellationRequested: (listener: (e: unknown) => unknown) => {
      listeners.add(listener);
      return {
        dispose: () => {
          listeners.delete(listener);
        },
      };
    },
  };
  return {
    token,
    cancel: () => {
      cancelled = true;
      for (const listener of Array.from(listeners)) {
        listener(undefined);
      }
    },
  };
}

function parseResult(result: vscode.LanguageModelToolResult): Record<string, unknown> {
  const first = result.content[0] as { value: string };
  return JSON.parse(first.value) as Record<string, unknown>;
}

function createHarness(overrides?: {
  replConnected?: boolean;
  atConnected?: boolean;
  ports?: SerialPortInfo[];
  replClient?: Partial<AdaptiveReplClient>;
  fsClient?: Partial<DeviceFsClient>;
  atClient?: Partial<AtClient>;
}) {
  registeredTools.clear();

  let replConnected = overrides?.replConnected ?? true;
  let atConnected = overrides?.atConnected ?? true;
  let replPortPath: string | undefined = replConnected ? '/dev/ttyUSB2' : undefined;
  let atPortPath: string | undefined = atConnected ? '/dev/ttyUSB1' : undefined;

  const replClient = {
    getActiveMode: vi.fn(() => 'raw' as const),
    exec: vi.fn(async () => ({
      stdout: 'hello\n',
      stderr: '',
      success: true,
      modeUsed: 'raw' as const,
    })),
    runFile: vi.fn(async () => ({
      stdout: 'from file\n',
      stderr: '',
      success: true,
      modeUsed: 'raw' as const,
    })),
    interrupt: vi.fn(async () => undefined),
    softReset: vi.fn(async () => undefined),
    ...overrides?.replClient,
  } as unknown as AdaptiveReplClient;

  const fsClient = {
    listDir: vi.fn(async () => [
      { name: 'main.py', path: '/usr/main.py', type: 'file' as const, size: 42 },
    ]),
    stat: vi.fn(async (p: string) => ({
      name: path.posix.basename(p),
      path: p,
      type: 'file' as const,
      size: 11,
    })),
    readFile: vi.fn(async () => new TextEncoder().encode('print("hi")')),
    writeFile: vi.fn(async () => undefined),
    mkdir: vi.fn(async () => undefined),
    rename: vi.fn(async () => undefined),
    removeFile: vi.fn(async () => undefined),
    removeDir: vi.fn(async () => undefined),
    ...overrides?.fsClient,
  } as unknown as DeviceFsClient;

  const atClient = {
    sendCommand: vi.fn(async (command: string) => ({
      command,
      lines: ['+CSQ: 24,99'],
      raw: '+CSQ: 24,99\r\nOK\r\n',
      status: 'OK' as const,
    })),
    ...overrides?.atClient,
  } as unknown as AtClient;

  const connectionManager = {
    get isReplConnected() {
      return replConnected;
    },
    get isAtConnected() {
      return atConnected;
    },
    getReplPortPath: vi.fn(() => replPortPath),
    getReplBaudRate: vi.fn(() => (replConnected ? 115200 : undefined)),
    getLastReplPort: vi.fn(() => '/dev/ttyUSB2'),
    getAtPortPath: vi.fn(() => atPortPath),
    getAtBaudRate: vi.fn(() => (atConnected ? 115200 : undefined)),
    getLastAtPort: vi.fn(() => '/dev/ttyUSB1'),
    getReplClient: vi.fn(() => (replConnected ? replClient : undefined)),
    getFsClient: vi.fn(() => (replConnected ? fsClient : undefined)),
    getAtClient: vi.fn(() => (atConnected ? atClient : undefined)),
    getSettings: vi.fn(() => ({
      baudRate: 115200,
      atBaudRate: 115200,
      replMode: 'auto' as const,
      transferChunkSize: 512,
      defaultRemoteRoot: '/usr',
      syncIgnorePatterns: [],
      commandTimeoutMs: 5000,
    })),
    connectRepl: vi.fn(async (port: string) => {
      replConnected = true;
      replPortPath = port;
    }),
    disconnectRepl: vi.fn(async () => {
      replConnected = false;
      replPortPath = undefined;
    }),
    connectAt: vi.fn(async (port: string) => {
      atConnected = true;
      atPortPath = port;
    }),
    disconnectAt: vi.fn(async () => {
      atConnected = false;
      atPortPath = undefined;
    }),
  } as unknown as ConnectionManager;

  const deviceFsProvider = { refresh: vi.fn() };
  const outputChannel = { append: vi.fn(), appendLine: vi.fn() };
  const context = { subscriptions: [] as vscode.Disposable[] } as unknown as vscode.ExtensionContext;

  const ports: SerialPortInfo[] = overrides?.ports ?? [
    {
      path: '/dev/ttyUSB2',
      vendorId: '2c7c',
      productId: '0901',
      manufacturer: 'Quectel',
      pnpId: 'usb-Quectel_EC800M-if04',
    },
  ];

  registerLanguageModelTools(context, {
    connectionManager,
    deviceFsProvider,
    outputChannel,
    listPorts: async () => ports,
  });

  return {
    context,
    connectionManager,
    replClient,
    fsClient,
    atClient,
    deviceFsProvider,
    outputChannel,
  };
}

describe('LanguageModelTools', () => {
  afterEach(() => {
    registeredTools.clear();
  });

  it('registers the exact set of tools declared in package.json', async () => {
    const { context } = createHarness();
    const pkgRaw = await fs.readFile(path.resolve('package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as {
      contributes: { languageModelTools: Array<{ name: string }> };
    };

    const manifestNames = pkg.contributes.languageModelTools.map((t) => t.name).sort();
    const registeredNames = Array.from(registeredTools.keys()).sort();

    expect(registeredNames).toEqual(manifestNames);
    expect(context.subscriptions).toHaveLength(10);
  });

  it('omits confirmationMessages for read-only tools and provides them for mutating tools', () => {
    createHarness();
    const { token } = createCancellationToken();

    const readOnlyInvocations = [
      ['quecpython_list_ports', {}],
      ['quecpython_list_files', { remote_path: '/usr' }],
      ['quecpython_read_file', { remote_path: '/usr/main.py' }],
    ] as const;

    for (const [name, input] of readOnlyInvocations) {
      const prepared = registeredTools.get(name)!.prepareInvocation!({ input }, token);
      expect(prepared.invocationMessage).toBeTruthy();
      expect(prepared.confirmationMessages).toBeUndefined();
    }

    const mutatingInvocations = [
      ['quecpython_manage_connection', { action: 'connect', role: 'repl', port_path: '/dev/ttyUSB2' }],
      ['quecpython_run_python', { code: 'print(1)' }],
      ['quecpython_control_repl', { action: 'interrupt' }],
      ['quecpython_write_file', { remote_path: '/usr/a.py', content: 'x = 1' }],
      ['quecpython_manage_fs', { action: 'mkdir', remote_path: '/usr/lib' }],
      ['quecpython_delete_entry', { remote_path: '/usr/a.py' }],
      ['quecpython_send_at', { command: 'AT+CSQ' }],
    ] as const;

    for (const [name, input] of mutatingInvocations) {
      const prepared = registeredTools.get(name)!.prepareInvocation!({ input }, token);
      expect(prepared.invocationMessage).toBeTruthy();
      expect(prepared.confirmationMessages).toBeDefined();
      expect(prepared.confirmationMessages.title).toBeTruthy();
      expect(prepared.confirmationMessages.message.value).toBeTruthy();
    }
  });

  it('quecpython_list_ports returns classified ports and connection status', async () => {
    createHarness();
    const { token } = createCancellationToken();

    const result = await registeredTools.get('quecpython_list_ports')!.invoke({ input: {} }, token);
    const data = parseResult(result) as {
      connection: { repl: { connected: boolean; portPath: string; activeMode: string } };
      ports: Array<{ path: string; isQuectel: boolean }>;
    };

    expect(data.connection.repl.connected).toBe(true);
    expect(data.connection.repl.portPath).toBe('/dev/ttyUSB2');
    expect(data.connection.repl.activeMode).toBe('raw');
    expect(data.ports).toHaveLength(1);
    expect(data.ports[0].path).toBe('/dev/ttyUSB2');
    expect(data.ports[0].isQuectel).toBe(true);
  });

  it('quecpython_manage_connection connects and disconnects REPL and AT ports', async () => {
    const { connectionManager } = createHarness({ replConnected: false, atConnected: false });
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_manage_connection')!;

    await expect(
      tool.invoke({ input: { action: 'connect', role: 'repl' } }, token),
    ).rejects.toThrow('port_path is required');

    const connRepl = parseResult(
      await tool.invoke(
        { input: { action: 'connect', role: 'repl', port_path: '/dev/ttyUSB2', baud_rate: 115200 } },
        token,
      ),
    );
    expect(connectionManager.connectRepl).toHaveBeenCalledWith('/dev/ttyUSB2', 115200);
    expect(connRepl.connected).toBe(true);

    const discRepl = parseResult(
      await tool.invoke({ input: { action: 'disconnect', role: 'repl' } }, token),
    );
    expect(connectionManager.disconnectRepl).toHaveBeenCalled();
    expect(discRepl.connected).toBe(false);

    const connAt = parseResult(
      await tool.invoke({ input: { action: 'connect', role: 'at', port_path: '/dev/ttyUSB1' } }, token),
    );
    expect(connectionManager.connectAt).toHaveBeenCalledWith('/dev/ttyUSB1', undefined);
    expect(connAt.connected).toBe(true);
  });

  it('throws actionable errors when REPL or AT port is disconnected', async () => {
    createHarness({ replConnected: false, atConnected: false });
    const { token } = createCancellationToken();

    await expect(
      registeredTools.get('quecpython_run_python')!.invoke({ input: { code: 'print(1)' } }, token),
    ).rejects.toThrow('quecpython_manage_connection');

    await expect(
      registeredTools.get('quecpython_list_files')!.invoke({ input: {} }, token),
    ).rejects.toThrow('quecpython_manage_connection');

    await expect(
      registeredTools.get('quecpython_send_at')!.invoke({ input: { command: 'AT' } }, token),
    ).rejects.toThrow('quecpython_manage_connection');
  });

  it('quecpython_run_python supports code, remote_path, default/zero timeout, and partial stdout on timeout', async () => {
    const execMock = vi.fn(async (_code: string, opts?: ReplExecOptions) => {
      opts?.onStdout?.('line1\n');
      return { stdout: 'line1\n', stderr: '', success: true, modeUsed: 'raw' as const };
    });
    const { replClient } = createHarness({ replClient: { exec: execMock } });
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_run_python')!;

    await expect(tool.invoke({ input: {} }, token)).rejects.toThrow('Provide exactly one');
    await expect(
      tool.invoke({ input: { code: 'print(1)', remote_path: '/usr/main.py' } }, token),
    ).rejects.toThrow('Provide exactly one');

    const resCode = parseResult(await tool.invoke({ input: { code: 'print("line1")' } }, token));
    expect(resCode.success).toBe(true);
    expect(resCode.stdout).toBe('line1\n');
    expect(execMock.mock.calls[0][1]?.timeoutMs).toBe(DEFAULT_RUN_PYTHON_TIMEOUT_MS);

    await tool.invoke({ input: { remote_path: '/usr/main.py', timeout_ms: 0 } }, token);
    expect(replClient.runFile).toHaveBeenCalledWith(
      '/usr/main.py',
      expect.objectContaining({ timeoutMs: 0 }),
    );

    execMock.mockImplementationOnce(async (_code: string, opts?: ReplExecOptions) => {
      opts?.onStdout?.('partial log\n');
      throw new Error('Timed out after 500ms waiting for Raw REPL execution result');
    });
    const timedOut = parseResult(
      await tool.invoke({ input: { code: 'while True: pass', timeout_ms: 500 } }, token),
    );
    expect(timedOut.success).toBe(false);
    expect(timedOut.timedOut).toBe(true);
    expect(timedOut.partialStdout).toBe('partial log\n');
  });

  it('quecpython_run_python handles CancellationToken abort', async () => {
    const execMock = vi.fn(
      (_code: string, opts?: ReplExecOptions) =>
        new Promise<never>((_resolve, reject) => {
          opts?.onStdout?.('starting...\n');
          opts?.signal?.addEventListener('abort', () => {
            const err = new Error('Cancelled');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    );
    createHarness({ replClient: { exec: execMock } });
    const { token, cancel } = createCancellationToken();

    const promise = registeredTools
      .get('quecpython_run_python')!
      .invoke({ input: { code: 'import utime\nutime.sleep(60)', timeout_ms: 0 } }, token);
    cancel();

    const res = parseResult(await promise);
    expect(res.success).toBe(false);
    expect(res.cancelled).toBe(true);
    expect(res.partialStdout).toBe('starting...\n');
  });

  it('quecpython_control_repl dispatches interrupt and soft_reset', async () => {
    const { replClient } = createHarness();
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_control_repl')!;

    await tool.invoke({ input: { action: 'interrupt' } }, token);
    expect(replClient.interrupt).toHaveBeenCalledTimes(1);

    await tool.invoke({ input: { action: 'soft_reset' } }, token);
    expect(replClient.softReset).toHaveBeenCalledTimes(1);
  });

  it('quecpython_read_file reads UTF-8 text and rejects binary or oversized files', async () => {
    const { fsClient } = createHarness();
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_read_file')!;

    const ok = parseResult(await tool.invoke({ input: { remote_path: '/usr/main.py' } }, token));
    expect(ok.content).toBe('print("hi")');
    expect(ok.size).toBe(11);

    vi.mocked(fsClient.readFile).mockResolvedValueOnce(new Uint8Array([0x00, 0x01, 0x02]));
    await expect(
      tool.invoke({ input: { remote_path: '/usr/bin.dat' } }, token),
    ).rejects.toThrow('appears to be binary');

    vi.mocked(fsClient.stat).mockResolvedValueOnce({
      name: 'huge.log',
      path: '/usr/huge.log',
      type: 'file',
      size: MAX_READ_FILE_BYTES + 1,
    });
    await expect(
      tool.invoke({ input: { remote_path: '/usr/huge.log' } }, token),
    ).rejects.toThrow('exceeds');
  });

  it('quecpython_write_file writes inline content or uploads local file and refreshes tree', async () => {
    const { fsClient, deviceFsProvider } = createHarness();
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_write_file')!;

    const resInline = parseResult(
      await tool.invoke({ input: { remote_path: '/usr/app.py', content: 'print(42)' } }, token),
    );
    expect(resInline.bytesWritten).toBe(9);
    expect(fsClient.writeFile).toHaveBeenCalledWith(
      '/usr/app.py',
      new TextEncoder().encode('print(42)'),
      expect.objectContaining({ createParents: true }),
    );
    expect(deviceFsProvider.refresh).toHaveBeenCalledTimes(1);

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'qpy-tool-'));
    const localFile = path.join(tmpDir, 'data.bin');
    await fs.writeFile(localFile, Buffer.from([1, 2, 3, 4]));
    try {
      const resLocal = parseResult(
        await tool.invoke(
          { input: { remote_path: '/usr/data.bin', local_path: localFile } },
          token,
        ),
      );
      expect(resLocal.bytesWritten).toBe(4);
      expect(resLocal.source).toBe(localFile);
      expect(deviceFsProvider.refresh).toHaveBeenCalledTimes(2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('quecpython_manage_fs and quecpython_delete_entry perform FS mutations and refresh tree', async () => {
    const { fsClient, deviceFsProvider } = createHarness();
    const { token } = createCancellationToken();

    const manageTool = registeredTools.get('quecpython_manage_fs')!;
    await manageTool.invoke({ input: { action: 'mkdir', remote_path: '/usr/lib' } }, token);
    expect(fsClient.mkdir).toHaveBeenCalledWith('/usr/lib', true);

    await manageTool.invoke(
      { input: { action: 'rename', remote_path: '/usr/a.py', new_path: '/usr/b.py' } },
      token,
    );
    expect(fsClient.rename).toHaveBeenCalledWith('/usr/a.py', '/usr/b.py');

    const deleteTool = registeredTools.get('quecpython_delete_entry')!;
    await deleteTool.invoke({ input: { remote_path: '/usr/b.py' } }, token);
    expect(fsClient.removeFile).toHaveBeenCalledWith('/usr/b.py');

    vi.mocked(fsClient.stat).mockResolvedValueOnce({
      name: 'lib',
      path: '/usr/lib',
      type: 'directory',
      size: 0,
    });
    await deleteTool.invoke({ input: { remote_path: '/usr/lib', recursive: true } }, token);
    expect(fsClient.removeDir).toHaveBeenCalledWith('/usr/lib', true);

    expect(deviceFsProvider.refresh).toHaveBeenCalledTimes(4);
  });

  it('quecpython_send_at forwards command, timeout_ms, and cancellation signal', async () => {
    const { atClient } = createHarness();
    const { token } = createCancellationToken();
    const tool = registeredTools.get('quecpython_send_at')!;

    const res = parseResult(
      await tool.invoke({ input: { command: 'AT+CSQ', timeout_ms: 0 } }, token),
    );
    expect(res.status).toBe('OK');
    expect(res.lines).toEqual(['+CSQ: 24,99']);
    expect(atClient.sendCommand).toHaveBeenCalledWith('AT+CSQ', 0, expect.any(AbortSignal));
  });
});

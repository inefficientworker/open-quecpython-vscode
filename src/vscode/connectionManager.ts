import * as vscode from 'vscode';
import { AtClient } from '../core/atClient.js';
import { DeviceFsClient } from '../core/deviceFsClient.js';
import { AdaptiveReplClient } from '../core/replClient.js';
import { SerialSession } from '../core/serialSession.js';
import { NodeSerialTransport } from '../core/transport/nodeSerialTransport.js';
import { DEFAULT_SYNC_IGNORE_PATTERNS } from '../core/syncPlanner.js';
import { ReplMode } from '../core/types.js';

const LAST_REPL_PORT_KEY = 'openQuecPython.lastReplPort';
const LAST_AT_PORT_KEY = 'openQuecPython.lastAtPort';

export interface ExtensionSettings {
  baudRate: number;
  atBaudRate: number;
  replMode: ReplMode;
  transferChunkSize: number;
  defaultRemoteRoot: string;
  syncIgnorePatterns: string[];
  commandTimeoutMs: number;
}

export class ConnectionManager implements vscode.Disposable {
  private readonly context: vscode.ExtensionContext;
  private readonly changeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangeConnection = this.changeEmitter.event;

  private replSession: SerialSession | undefined;
  private replClient: AdaptiveReplClient | undefined;
  private fsClient: DeviceFsClient | undefined;
  private replPortPath: string | undefined;
  private replBaudRate: number | undefined;
  private replClosingByUser = false;

  private atSession: SerialSession | undefined;
  private atClient: AtClient | undefined;
  private atPortPath: string | undefined;
  private atBaudRate: number | undefined;
  private atClosingByUser = false;

  private readonly disposables: vscode.Disposable[] = [];

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.disposables.push(
      this.changeEmitter,
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('openQuecPython')) {
          const settings = this.getSettings();
          if (this.replClient) {
            this.replClient.setMode(settings.replMode);
          }
          this.changeEmitter.fire();
        }
      }),
    );
    void this.syncContextKeys();
  }

  public getSettings(): ExtensionSettings {
    const cfg = vscode.workspace.getConfiguration('openQuecPython');
    const rawRoot = cfg.get<string>('defaultRemoteRoot', '/usr');
    const defaultRemoteRoot = rawRoot === '/' ? '/' : '/usr';
    const rawMode = cfg.get<string>('replMode', 'auto');
    const replMode: ReplMode =
      rawMode === 'raw' || rawMode === 'friendly' || rawMode === 'auto' ? rawMode : 'auto';

    return {
      baudRate: cfg.get<number>('baudRate', 115200),
      atBaudRate: cfg.get<number>('atBaudRate', 115200),
      replMode,
      transferChunkSize: cfg.get<number>('transferChunkSize', 512),
      defaultRemoteRoot,
      syncIgnorePatterns: cfg.get<string[]>('syncIgnorePatterns', DEFAULT_SYNC_IGNORE_PATTERNS),
      commandTimeoutMs: cfg.get<number>('commandTimeoutMs', 5000),
    };
  }

  public getLastReplPort(): string | undefined {
    return this.context.workspaceState.get<string>(LAST_REPL_PORT_KEY);
  }

  public getLastAtPort(): string | undefined {
    return this.context.workspaceState.get<string>(LAST_AT_PORT_KEY);
  }

  public get isReplConnected(): boolean {
    return Boolean(this.replSession?.isOpen);
  }

  public get isAtConnected(): boolean {
    return Boolean(this.atSession?.isOpen);
  }

  public getReplSession(): SerialSession | undefined {
    return this.replSession;
  }

  public getReplClient(): AdaptiveReplClient | undefined {
    return this.replClient;
  }

  public getFsClient(): DeviceFsClient | undefined {
    return this.fsClient;
  }

  public getReplPortPath(): string | undefined {
    return this.replPortPath;
  }

  public getReplBaudRate(): number | undefined {
    return this.replBaudRate;
  }

  public getAtSession(): SerialSession | undefined {
    return this.atSession;
  }

  public getAtClient(): AtClient | undefined {
    return this.atClient;
  }

  public getAtPortPath(): string | undefined {
    return this.atPortPath;
  }

  public getAtBaudRate(): number | undefined {
    return this.atBaudRate;
  }

  public async connectRepl(portPath: string, baudRate?: number): Promise<void> {
    if (this.atPortPath === portPath && this.isAtConnected) {
      await this.disconnectAt();
    }
    if (this.isReplConnected) {
      await this.disconnectRepl();
    }

    const settings = this.getSettings();
    const targetBaud = baudRate ?? settings.baudRate;
    const transport = new NodeSerialTransport({ path: portPath, baudRate: targetBaud });
    const session = new SerialSession(transport);

    this.replClosingByUser = false;
    session.onClose(() => {
      const wasExpected = this.replClosingByUser;
      if (this.replSession === session) {
        this.clearReplState();
        void this.syncContextKeys();
        this.changeEmitter.fire();
        if (!wasExpected) {
          void vscode.window.showWarningMessage(
            `QuecPython REPL serial port ${portPath} disconnected.`,
          );
        }
      }
    });

    session.onError((err) => {
      void vscode.window.showErrorMessage(`QuecPython REPL error (${portPath}): ${err.message}`);
    });

    await session.open();

    this.replSession = session;
    this.replPortPath = portPath;
    this.replBaudRate = targetBaud;
    this.replClient = new AdaptiveReplClient(session, {
      mode: settings.replMode,
      commandTimeoutMs: settings.commandTimeoutMs,
    });
    this.fsClient = new DeviceFsClient(this.replClient, settings.transferChunkSize);

    await this.context.workspaceState.update(LAST_REPL_PORT_KEY, portPath);
    await this.syncContextKeys();
    this.changeEmitter.fire();
  }

  public async disconnectRepl(): Promise<void> {
    const session = this.replSession;
    if (!session) {
      return;
    }
    this.replClosingByUser = true;
    try {
      await session.close();
    } finally {
      this.clearReplState();
      await this.syncContextKeys();
      this.changeEmitter.fire();
    }
  }

  public async connectAt(portPath: string, baudRate?: number): Promise<void> {
    if (this.replPortPath === portPath && this.isReplConnected) {
      await this.disconnectRepl();
    }
    if (this.isAtConnected) {
      await this.disconnectAt();
    }

    const settings = this.getSettings();
    const targetBaud = baudRate ?? settings.atBaudRate;
    const transport = new NodeSerialTransport({ path: portPath, baudRate: targetBaud });
    const session = new SerialSession(transport);

    this.atClosingByUser = false;
    session.onClose(() => {
      const wasExpected = this.atClosingByUser;
      if (this.atSession === session) {
        this.clearAtState();
        void this.syncContextKeys();
        this.changeEmitter.fire();
        if (!wasExpected) {
          void vscode.window.showWarningMessage(
            `QuecPython AT serial port ${portPath} disconnected.`,
          );
        }
      }
    });

    session.onError((err) => {
      void vscode.window.showErrorMessage(`QuecPython AT error (${portPath}): ${err.message}`);
    });

    await session.open();

    this.atSession = session;
    this.atPortPath = portPath;
    this.atBaudRate = targetBaud;
    this.atClient = new AtClient(session, settings.commandTimeoutMs);

    await this.context.workspaceState.update(LAST_AT_PORT_KEY, portPath);
    await this.syncContextKeys();
    this.changeEmitter.fire();
  }

  public async disconnectAt(): Promise<void> {
    const session = this.atSession;
    if (!session) {
      return;
    }
    this.atClosingByUser = true;
    try {
      await session.close();
    } finally {
      this.clearAtState();
      await this.syncContextKeys();
      this.changeEmitter.fire();
    }
  }

  public async disconnectAll(): Promise<void> {
    await Promise.all([this.disconnectRepl(), this.disconnectAt()]);
  }

  public dispose(): void {
    void this.disconnectAll();
    for (const d of this.disposables) {
      d.dispose();
    }
  }

  private clearReplState(): void {
    this.replSession?.dispose();
    this.replSession = undefined;
    this.replClient = undefined;
    this.fsClient = undefined;
    this.replPortPath = undefined;
    this.replBaudRate = undefined;
  }

  private clearAtState(): void {
    this.atSession?.dispose();
    this.atSession = undefined;
    this.atClient = undefined;
    this.atPortPath = undefined;
    this.atBaudRate = undefined;
  }

  private async syncContextKeys(): Promise<void> {
    await Promise.all([
      vscode.commands.executeCommand('setContext', 'openQuecPython.replConnected', this.isReplConnected),
      vscode.commands.executeCommand('setContext', 'openQuecPython.atConnected', this.isAtConnected),
    ]);
  }
}

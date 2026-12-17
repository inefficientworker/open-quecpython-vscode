import * as vscode from 'vscode';
import { AtClient } from '../core/atClient.js';
import { DeviceFsClient } from '../core/deviceFsClient.js';
import { createRememberedSerialPort } from '../core/quectelUsb.js';
import { AdaptiveReplClient } from '../core/replClient.js';
import { SerialSession } from '../core/serialSession.js';
import { NodeSerialTransport } from '../core/transport/nodeSerialTransport.js';
import { DEFAULT_SYNC_IGNORE_PATTERNS } from '../core/syncPlanner.js';
import {
  PortRole,
  RememberedSerialPort,
  ReplMode,
  SerialPortInfo,
} from '../core/types.js';

const LAST_REPL_PORT_KEY = 'openQuecPython.lastReplPort';
const LAST_AT_PORT_KEY = 'openQuecPython.lastAtPort';
const LAST_REPL_PORT_RECORD_KEY = 'openQuecPython.lastReplPortRecord';
const LAST_AT_PORT_RECORD_KEY = 'openQuecPython.lastAtPortRecord';

export const MIN_AUTO_REFRESH_INTERVAL_MS = 1000;
export const MAX_AUTO_REFRESH_INTERVAL_MS = 300000;
export const DEFAULT_AUTO_REFRESH_INTERVAL_MS = 5000;

export interface ConnectionEvent {
  role: PortRole;
  portPath: string;
}

export interface DisconnectionEvent {
  role: PortRole;
  portPath?: string;
  byUser: boolean;
}

export interface ExtensionSettings {
  baudRate: number;
  atBaudRate: number;
  replMode: ReplMode;
  transferChunkSize: number;
  defaultRemoteRoot: string;
  syncIgnorePatterns: string[];
  commandTimeoutMs: number;
  autoConnectLastPort: boolean;
  autoRefreshPorts: boolean;
  autoRefreshIntervalMs: number;
  promptAutoRefreshPorts: boolean;
}

export class ConnectionManager implements vscode.Disposable {
  private readonly context: vscode.ExtensionContext;
  private readonly changeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangeConnection = this.changeEmitter.event;
  private readonly connectEmitter = new vscode.EventEmitter<ConnectionEvent>();
  public readonly onDidConnect = this.connectEmitter.event;
  private readonly disconnectEmitter = new vscode.EventEmitter<DisconnectionEvent>();
  public readonly onDidDisconnect = this.disconnectEmitter.event;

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
      this.connectEmitter,
      this.disconnectEmitter,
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

    const rawInterval = cfg.get<number>(
      'autoRefreshIntervalMs',
      DEFAULT_AUTO_REFRESH_INTERVAL_MS,
    );
    const autoRefreshIntervalMs = Number.isFinite(rawInterval)
      ? Math.min(MAX_AUTO_REFRESH_INTERVAL_MS, Math.max(MIN_AUTO_REFRESH_INTERVAL_MS, Math.round(rawInterval)))
      : DEFAULT_AUTO_REFRESH_INTERVAL_MS;

    return {
      baudRate: cfg.get<number>('baudRate', 115200),
      atBaudRate: cfg.get<number>('atBaudRate', 115200),
      replMode,
      transferChunkSize: cfg.get<number>('transferChunkSize', 512),
      defaultRemoteRoot,
      syncIgnorePatterns: cfg.get<string[]>('syncIgnorePatterns', DEFAULT_SYNC_IGNORE_PATTERNS),
      commandTimeoutMs: cfg.get<number>('commandTimeoutMs', 5000),
      autoConnectLastPort: cfg.get<boolean>('autoConnectLastPort', true),
      autoRefreshPorts: cfg.get<boolean>('autoRefreshPorts', false),
      autoRefreshIntervalMs,
      promptAutoRefreshPorts: cfg.get<boolean>('promptAutoRefreshPorts', true),
    };
  }

  public getLastReplPort(): string | undefined {
    return this.context.workspaceState.get<string>(LAST_REPL_PORT_KEY);
  }

  public getLastAtPort(): string | undefined {
    return this.context.workspaceState.get<string>(LAST_AT_PORT_KEY);
  }

  public getLastReplPortRecord(): RememberedSerialPort | undefined {
    return this.context.workspaceState.get<RememberedSerialPort>(LAST_REPL_PORT_RECORD_KEY);
  }

  public getLastAtPortRecord(): RememberedSerialPort | undefined {
    return this.context.workspaceState.get<RememberedSerialPort>(LAST_AT_PORT_RECORD_KEY);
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

  public async connectRepl(
    portPath: string,
    baudRate?: number,
    portInfo?: SerialPortInfo,
  ): Promise<void> {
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
        this.disconnectEmitter.fire({ role: 'repl', portPath, byUser: wasExpected });
        this.changeEmitter.fire();
        if (!wasExpected) {
          void vscode.window.showWarningMessage(
            vscode.l10n.t('QuecPython REPL serial port {0} disconnected.', portPath),
          );
        }
      }
    });

    session.onError((err) => {
      void vscode.window.showErrorMessage(
        vscode.l10n.t('QuecPython REPL error ({0}): {1}', portPath, err.message),
      );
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

    const remembered = await this.resolveRememberedPort(portPath, portInfo);
    await this.context.workspaceState.update(LAST_REPL_PORT_KEY, portPath);
    if (remembered) {
      await this.context.workspaceState.update(LAST_REPL_PORT_RECORD_KEY, remembered);
    }
    await this.syncContextKeys();
    this.connectEmitter.fire({ role: 'repl', portPath });
    this.changeEmitter.fire();
  }

  public async disconnectRepl(): Promise<void> {
    const session = this.replSession;
    if (!session) {
      return;
    }
    const portPath = this.replPortPath;
    this.replClosingByUser = true;
    try {
      await session.close();
    } finally {
      if (this.replSession === session) {
        this.clearReplState();
        await this.syncContextKeys();
        this.disconnectEmitter.fire({ role: 'repl', portPath, byUser: true });
        this.changeEmitter.fire();
      } else {
        await this.syncContextKeys();
      }
    }
  }

  public async connectAt(
    portPath: string,
    baudRate?: number,
    portInfo?: SerialPortInfo,
  ): Promise<void> {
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
        this.disconnectEmitter.fire({ role: 'at', portPath, byUser: wasExpected });
        this.changeEmitter.fire();
        if (!wasExpected) {
          void vscode.window.showWarningMessage(
            vscode.l10n.t('QuecPython AT serial port {0} disconnected.', portPath),
          );
        }
      }
    });

    session.onError((err) => {
      void vscode.window.showErrorMessage(
        vscode.l10n.t('QuecPython AT error ({0}): {1}', portPath, err.message),
      );
    });

    await session.open();

    this.atSession = session;
    this.atPortPath = portPath;
    this.atBaudRate = targetBaud;
    this.atClient = new AtClient(session, settings.commandTimeoutMs);

    const remembered = await this.resolveRememberedPort(portPath, portInfo);
    await this.context.workspaceState.update(LAST_AT_PORT_KEY, portPath);
    if (remembered) {
      await this.context.workspaceState.update(LAST_AT_PORT_RECORD_KEY, remembered);
    }
    await this.syncContextKeys();
    this.connectEmitter.fire({ role: 'at', portPath });
    this.changeEmitter.fire();
  }

  public async disconnectAt(): Promise<void> {
    const session = this.atSession;
    if (!session) {
      return;
    }
    const portPath = this.atPortPath;
    this.atClosingByUser = true;
    try {
      await session.close();
    } finally {
      if (this.atSession === session) {
        this.clearAtState();
        await this.syncContextKeys();
        this.disconnectEmitter.fire({ role: 'at', portPath, byUser: true });
        this.changeEmitter.fire();
      } else {
        await this.syncContextKeys();
      }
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

  private async resolveRememberedPort(
    portPath: string,
    portInfo?: SerialPortInfo,
  ): Promise<RememberedSerialPort | undefined> {
    if (portInfo && portInfo.path === portPath) {
      return createRememberedSerialPort(portInfo);
    }
    try {
      const ports = await NodeSerialTransport.listPorts();
      const matched = ports.find((p) => p.path === portPath);
      if (matched) {
        return createRememberedSerialPort(matched);
      }
    } catch {
      // Ignore enumeration errors when persisting last port identity.
    }
    return undefined;
  }

  private async syncContextKeys(): Promise<void> {
    await Promise.all([
      vscode.commands.executeCommand('setContext', 'openQuecPython.replConnected', this.isReplConnected),
      vscode.commands.executeCommand('setContext', 'openQuecPython.atConnected', this.isAtConnected),
    ]);
  }
}

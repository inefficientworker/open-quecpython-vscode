import * as vscode from 'vscode';
import { matchesRememberedSerialPort } from '../core/quectelUsb.js';
import { NodeSerialTransport } from '../core/transport/nodeSerialTransport.js';
import { PortRole, RememberedSerialPort, SerialPortInfo } from '../core/types.js';
import {
  ConnectionEvent,
  ConnectionManager,
  DisconnectionEvent,
  MAX_AUTO_REFRESH_INTERVAL_MS,
  MIN_AUTO_REFRESH_INTERVAL_MS,
} from './connectionManager.js';

export interface PortMonitorConnectionAdapter {
  readonly isReplConnected: boolean;
  readonly isAtConnected: boolean;
  readonly onDidChangeConnection: vscode.Event<void>;
  readonly onDidConnect: vscode.Event<ConnectionEvent>;
  readonly onDidDisconnect: vscode.Event<DisconnectionEvent>;
  getSettings(): ReturnType<ConnectionManager['getSettings']>;
  getReplPortPath(): string | undefined;
  getAtPortPath(): string | undefined;
  getLastReplPortRecord(): RememberedSerialPort | undefined;
  getLastAtPortRecord(): RememberedSerialPort | undefined;
  connectRepl(portPath: string, baudRate?: number, portInfo?: SerialPortInfo): Promise<void>;
  connectAt(portPath: string, baudRate?: number, portInfo?: SerialPortInfo): Promise<void>;
}

export interface PortMonitorOutputAdapter {
  appendLine(value: string): void;
}

export interface PortMonitorDependencies {
  listPorts?: () => Promise<SerialPortInfo[]>;
  showInformationMessage?: (
    message: string,
    ...items: string[]
  ) => Thenable<string | undefined>;
  showInputBox?: (options: vscode.InputBoxOptions) => Thenable<string | undefined>;
  updateSetting?: (key: string, value: unknown) => Thenable<void>;
}

export interface RefreshPortsOptions {
  forceNotify?: boolean;
}

function buildPortsSignature(ports: SerialPortInfo[]): string {
  return [...ports]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((p) =>
      [
        p.path,
        p.vendorId ?? '',
        p.productId ?? '',
        p.serialNumber ?? '',
        p.pnpId ?? '',
        p.locationId ?? '',
        p.friendlyName ?? '',
        p.manufacturer ?? '',
      ].join('\u0000'),
    )
    .join('\u0001');
}

function formatInterval(intervalMs: number): string {
  if (intervalMs % 1000 === 0) {
    return `${intervalMs / 1000}s`;
  }
  return `${intervalMs}ms`;
}

export class PortMonitor implements vscode.Disposable {
  private readonly connectionManager: PortMonitorConnectionAdapter;
  private readonly outputChannel: PortMonitorOutputAdapter;
  private readonly listPortsFn: () => Promise<SerialPortInfo[]>;
  private readonly showInformationMessageFn: (
    message: string,
    ...items: string[]
  ) => Thenable<string | undefined>;
  private readonly showInputBoxFn: (
    options: vscode.InputBoxOptions,
  ) => Thenable<string | undefined>;
  private readonly updateSettingFn: (key: string, value: unknown) => Thenable<void>;

  private readonly portsChangeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidChangePorts = this.portsChangeEmitter.event;

  private readonly failedRoles = new Set<PortRole>();
  private readonly pausedByUserDisconnect = new Set<PortRole>();
  private readonly connectingRoles = new Set<PortRole>();
  private readonly disposables: vscode.Disposable[] = [];

  private lastPorts: SerialPortInfo[] | undefined;
  private lastPortsSignature: string | undefined;
  private lastError: string | undefined;
  private inFlightRefresh: Promise<SerialPortInfo[]> | undefined;
  private pendingForceNotify = false;

  private timer: ReturnType<typeof setTimeout> | undefined;
  private scheduledIntervalMs: number | undefined;
  private hasPromptedThisSession = false;
  private disposed = false;

  constructor(
    connectionManager: PortMonitorConnectionAdapter,
    outputChannel: PortMonitorOutputAdapter,
    deps: PortMonitorDependencies = {},
  ) {
    this.connectionManager = connectionManager;
    this.outputChannel = outputChannel;
    this.listPortsFn = deps.listPorts ?? (() => NodeSerialTransport.listPorts());
    this.showInformationMessageFn =
      deps.showInformationMessage ??
      ((message, ...items) => vscode.window.showInformationMessage(message, ...items));
    this.showInputBoxFn =
      deps.showInputBox ?? ((options) => vscode.window.showInputBox(options));
    this.updateSettingFn =
      deps.updateSetting ??
      ((key, value) =>
        vscode.workspace
          .getConfiguration('openQuecPython')
          .update(key, value, vscode.ConfigurationTarget.Global));

    this.disposables.push(
      this.portsChangeEmitter,
      this.connectionManager.onDidConnect((e) => {
        this.failedRoles.delete(e.role);
        this.pausedByUserDisconnect.delete(e.role);
        this.syncTimer();
      }),
      this.connectionManager.onDidDisconnect((e) => {
        if (e.byUser) {
          this.pausedByUserDisconnect.add(e.role);
        }
        this.syncTimer();
      }),
      this.connectionManager.onDidChangeConnection(() => {
        this.syncTimer();
      }),
    );
  }

  public async start(): Promise<void> {
    if (this.disposed) {
      return;
    }
    const settings = this.connectionManager.getSettings();
    if (settings.autoConnectLastPort || settings.autoRefreshPorts) {
      await this.refreshPorts();
    } else {
      this.syncTimer();
    }
  }

  public getCachedPorts(): SerialPortInfo[] | undefined {
    return this.lastPorts;
  }

  public getLastError(): string | undefined {
    return this.lastError;
  }

  public hasAutoConnectFailed(role: PortRole): boolean {
    return this.failedRoles.has(role);
  }

  public isPausedByUserDisconnect(role: PortRole): boolean {
    return this.pausedByUserDisconnect.has(role);
  }

  public shouldAutoRefresh(): boolean {
    if (this.disposed) {
      return false;
    }
    const settings = this.connectionManager.getSettings();
    if (!settings.autoRefreshPorts) {
      return false;
    }
    if (!this.connectionManager.isReplConnected && !this.connectionManager.isAtConnected) {
      return true;
    }
    if (!this.connectionManager.isReplConnected && this.isRoleEligibleForAutoConnect('repl')) {
      return true;
    }
    if (!this.connectionManager.isAtConnected && this.isRoleEligibleForAutoConnect('at')) {
      return true;
    }
    return false;
  }

  public async refreshPorts(options?: RefreshPortsOptions): Promise<SerialPortInfo[]> {
    if (this.disposed) {
      return this.lastPorts ?? [];
    }
    if (options?.forceNotify) {
      this.pendingForceNotify = true;
    }
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const run = this.executeRefresh();
    this.inFlightRefresh = run;
    try {
      return await run;
    } finally {
      if (this.inFlightRefresh === run) {
        this.inFlightRefresh = undefined;
      }
      this.syncTimer();
    }
  }

  public async maybePromptAutoRefresh(): Promise<void> {
    if (this.disposed || this.hasPromptedThisSession) {
      return;
    }
    const settings = this.connectionManager.getSettings();
    if (settings.autoRefreshPorts || !settings.promptAutoRefreshPorts) {
      return;
    }

    this.hasPromptedThisSession = true;

    const enableAction = vscode.l10n.t('Enable');
    const configureAction = vscode.l10n.t('Configure Interval');
    const dismissAction = vscode.l10n.t("Don't Ask Again");

    const choice = await this.showInformationMessageFn(
      vscode.l10n.t(
        'Enable periodic serial port refresh while disconnected? (Current interval: {0})',
        formatInterval(settings.autoRefreshIntervalMs),
      ),
      enableAction,
      configureAction,
      dismissAction,
    );

    if (this.disposed) {
      return;
    }

    if (choice === enableAction) {
      await this.updateSettingFn('autoRefreshPorts', true);
      this.syncTimer();
    } else if (choice === configureAction) {
      const input = await this.showInputBoxFn({
        prompt: vscode.l10n.t(
          'Serial port auto-refresh interval in milliseconds ({0}–{1})',
          MIN_AUTO_REFRESH_INTERVAL_MS,
          MAX_AUTO_REFRESH_INTERVAL_MS,
        ),
        value: String(settings.autoRefreshIntervalMs),
        validateInput: (raw) => {
          const trimmed = raw.trim();
          const parsed = Number(trimmed);
          if (
            trimmed.length === 0 ||
            !Number.isInteger(parsed) ||
            parsed < MIN_AUTO_REFRESH_INTERVAL_MS ||
            parsed > MAX_AUTO_REFRESH_INTERVAL_MS
          ) {
            return vscode.l10n.t(
              'Enter an integer between {0} and {1}.',
              MIN_AUTO_REFRESH_INTERVAL_MS,
              MAX_AUTO_REFRESH_INTERVAL_MS,
            );
          }
          return undefined;
        },
      });
      if (input !== undefined && !this.disposed) {
        const intervalMs = Number(input.trim());
        await this.updateSettingFn('autoRefreshIntervalMs', intervalMs);
        await this.updateSettingFn('autoRefreshPorts', true);
        this.syncTimer();
      }
    } else if (choice === dismissAction) {
      await this.updateSettingFn('promptAutoRefreshPorts', false);
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTimer();
    for (const d of this.disposables) {
      d.dispose();
    }
  }

  private async executeRefresh(): Promise<SerialPortInfo[]> {
    const forceNotify = this.pendingForceNotify;
    this.pendingForceNotify = false;

    try {
      const ports = await this.listPortsFn();
      if (this.disposed) {
        return ports;
      }

      const nextSignature = buildPortsSignature(ports);
      const changed = this.lastError !== undefined || this.lastPortsSignature !== nextSignature;
      this.lastPorts = ports;
      this.lastPortsSignature = nextSignature;
      this.lastError = undefined;

      if (changed || forceNotify) {
        this.portsChangeEmitter.fire();
      }

      await this.tryAutoConnect(ports);
      return ports;
    } catch (err) {
      if (this.disposed) {
        return this.lastPorts ?? [];
      }
      const msg = err instanceof Error ? err.message : String(err);
      const changed = this.lastError !== msg;
      this.lastError = msg;
      if (changed || forceNotify) {
        this.portsChangeEmitter.fire();
      }
      this.outputChannel.appendLine(`[port-refresh] Failed to enumerate serial ports: ${msg}`);
      return this.lastPorts ?? [];
    }
  }

  private isRoleEligibleForAutoConnect(role: PortRole): boolean {
    const settings = this.connectionManager.getSettings();
    if (!settings.autoConnectLastPort) {
      return false;
    }
    if (role === 'repl' && this.connectionManager.isReplConnected) {
      return false;
    }
    if (role === 'at' && this.connectionManager.isAtConnected) {
      return false;
    }
    if (this.failedRoles.has(role) || this.pausedByUserDisconnect.has(role)) {
      return false;
    }
    if (this.connectingRoles.has(role)) {
      return false;
    }
    const remembered =
      role === 'repl'
        ? this.connectionManager.getLastReplPortRecord()
        : this.connectionManager.getLastAtPortRecord();
    return Boolean(remembered);
  }

  private async tryAutoConnect(ports: SerialPortInfo[]): Promise<void> {
    const roles: PortRole[] = ['repl', 'at'];
    for (const role of roles) {
      if (this.disposed || !this.isRoleEligibleForAutoConnect(role)) {
        continue;
      }

      const remembered =
        role === 'repl'
          ? this.connectionManager.getLastReplPortRecord()
          : this.connectionManager.getLastAtPortRecord();
      if (!remembered) {
        continue;
      }

      const matched = ports.find((port) => matchesRememberedSerialPort(remembered, port));
      if (!matched) {
        continue;
      }

      // Never steal a serial port that is currently active under the other role.
      if (
        role === 'repl' &&
        this.connectionManager.isAtConnected &&
        this.connectionManager.getAtPortPath() === matched.path
      ) {
        continue;
      }
      if (
        role === 'at' &&
        this.connectionManager.isReplConnected &&
        this.connectionManager.getReplPortPath() === matched.path
      ) {
        continue;
      }

      this.connectingRoles.add(role);
      try {
        if (role === 'repl') {
          await this.connectionManager.connectRepl(matched.path, undefined, matched);
        } else {
          await this.connectionManager.connectAt(matched.path, undefined, matched);
        }
        this.failedRoles.delete(role);
        this.pausedByUserDisconnect.delete(role);
        this.outputChannel.appendLine(
          `[auto-connect] Connected ${role.toUpperCase()} on ${matched.path}.`,
        );
      } catch (err) {
        this.failedRoles.add(role);
        const msg = err instanceof Error ? err.message : String(err);
        this.outputChannel.appendLine(
          `[auto-connect] Failed to connect ${role.toUpperCase()} on ${matched.path}: ${msg}. Will not retry until a connection succeeds.`,
        );
      } finally {
        this.connectingRoles.delete(role);
      }
    }
  }

  private syncTimer(): void {
    if (!this.shouldAutoRefresh()) {
      this.clearTimer();
      return;
    }

    const intervalMs = this.connectionManager.getSettings().autoRefreshIntervalMs;
    if (this.timer && this.scheduledIntervalMs === intervalMs) {
      return;
    }

    this.clearTimer();
    this.scheduledIntervalMs = intervalMs;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.scheduledIntervalMs = undefined;
      if (!this.shouldAutoRefresh()) {
        return;
      }
      void this.refreshPorts();
    }, intervalMs);
  }

  private clearTimer(): void {
    if (this.timer !== undefined) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.scheduledIntervalMs = undefined;
  }
}

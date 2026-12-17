import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('vscode', () => {
  class MockEventEmitter<T> {
    private readonly listeners = new Set<(e: T) => void>();

    public readonly event = (listener: (e: T) => void) => {
      this.listeners.add(listener);
      return {
        dispose: () => {
          this.listeners.delete(listener);
        },
      };
    };

    public fire(data?: T): void {
      for (const listener of Array.from(this.listeners)) {
        listener(data as T);
      }
    }

    public dispose(): void {
      this.listeners.clear();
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
    EventEmitter: MockEventEmitter,
    l10n: {
      t: formatL10n,
    },
    ConfigurationTarget: {
      Global: 1,
      Workspace: 2,
      WorkspaceFolder: 3,
    },
    window: {
      showInformationMessage: vi.fn(),
      showInputBox: vi.fn(),
    },
    workspace: {
      getConfiguration: vi.fn(() => ({
        update: vi.fn(),
      })),
    },
  };
});

import * as vscode from 'vscode';
import { RememberedSerialPort, SerialPortInfo } from '../../src/core/types.js';
import type {
  ConnectionEvent,
  DisconnectionEvent,
  ExtensionSettings,
} from '../../src/vscode/connectionManager.js';
import {
  PortMonitor,
  PortMonitorConnectionAdapter,
  PortMonitorDependencies,
} from '../../src/vscode/portMonitor.js';

interface FakeManagerHarness {
  adapter: PortMonitorConnectionAdapter;
  settings: ExtensionSettings;
  setReplConnected(portPath: string | undefined): void;
  setAtConnected(portPath: string | undefined): void;
  setLastReplRecord(record: RememberedSerialPort | undefined): void;
  setLastAtRecord(record: RememberedSerialPort | undefined): void;
  emitConnect(event: ConnectionEvent): void;
  emitDisconnect(event: DisconnectionEvent): void;
  emitConfigChange(): void;
  connectReplMock: ReturnType<typeof vi.fn>;
  connectAtMock: ReturnType<typeof vi.fn>;
  dispose(): void;
}

function createFakeManager(overrides: Partial<ExtensionSettings> = {}): FakeManagerHarness {
  const changeEmitter = new vscode.EventEmitter<void>();
  const connectEmitter = new vscode.EventEmitter<ConnectionEvent>();
  const disconnectEmitter = new vscode.EventEmitter<DisconnectionEvent>();

  let replPath: string | undefined;
  let atPath: string | undefined;
  let lastReplRecord: RememberedSerialPort | undefined;
  let lastAtRecord: RememberedSerialPort | undefined;

  const settings: ExtensionSettings = {
    baudRate: 115200,
    atBaudRate: 115200,
    replMode: 'auto',
    transferChunkSize: 512,
    defaultRemoteRoot: '/usr',
    syncIgnorePatterns: [],
    commandTimeoutMs: 5000,
    autoConnectLastPort: true,
    autoRefreshPorts: false,
    autoRefreshIntervalMs: 5000,
    promptAutoRefreshPorts: true,
    ...overrides,
  };

  const connectReplMock = vi.fn(async (portPath: string) => {
    replPath = portPath;
    connectEmitter.fire({ role: 'repl', portPath });
    changeEmitter.fire();
  });

  const connectAtMock = vi.fn(async (portPath: string) => {
    atPath = portPath;
    connectEmitter.fire({ role: 'at', portPath });
    changeEmitter.fire();
  });

  const adapter: PortMonitorConnectionAdapter = {
    get isReplConnected() {
      return replPath !== undefined;
    },
    get isAtConnected() {
      return atPath !== undefined;
    },
    onDidChangeConnection: changeEmitter.event,
    onDidConnect: connectEmitter.event,
    onDidDisconnect: disconnectEmitter.event,
    getSettings: () => settings,
    getReplPortPath: () => replPath,
    getAtPortPath: () => atPath,
    getLastReplPortRecord: () => lastReplRecord,
    getLastAtPortRecord: () => lastAtRecord,
    connectRepl: connectReplMock,
    connectAt: connectAtMock,
  };

  return {
    adapter,
    settings,
    setReplConnected: (p) => {
      replPath = p;
    },
    setAtConnected: (p) => {
      atPath = p;
    },
    setLastReplRecord: (r) => {
      lastReplRecord = r;
    },
    setLastAtRecord: (r) => {
      lastAtRecord = r;
    },
    emitConnect: (e) => {
      if (e.role === 'repl') {
        replPath = e.portPath;
      } else {
        atPath = e.portPath;
      }
      connectEmitter.fire(e);
      changeEmitter.fire();
    },
    emitDisconnect: (e) => {
      if (e.role === 'repl') {
        replPath = undefined;
      } else {
        atPath = undefined;
      }
      disconnectEmitter.fire(e);
      changeEmitter.fire();
    },
    emitConfigChange: () => {
      changeEmitter.fire();
    },
    connectReplMock,
    connectAtMock,
    dispose: () => {
      changeEmitter.dispose();
      connectEmitter.dispose();
      disconnectEmitter.dispose();
    },
  };
}

describe('PortMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const replPort: SerialPortInfo = {
    path: '/dev/ttyUSB3',
    vendorId: '2c7c',
    productId: '6002',
    serialNumber: 'SN001',
    locationId: '1-2:1.20',
  };

  const atPort: SerialPortInfo = {
    path: '/dev/ttyUSB1',
    vendorId: '2c7c',
    productId: '6002',
    serialNumber: 'SN001',
    locationId: '1-2:1.3',
  };

  it('auto-connects matching REPL and AT ports independently on refresh', async () => {
    const harness = createFakeManager();
    harness.setLastReplRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });
    harness.setLastAtRecord({
      path: '/dev/ttyUSB1',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });

    const logs: string[] = [];
    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: (line) => logs.push(line) },
      { listPorts: vi.fn(async () => [replPort, atPort]) },
    );

    await monitor.refreshPorts();

    expect(harness.connectReplMock).toHaveBeenCalledTimes(1);
    expect(harness.connectReplMock).toHaveBeenCalledWith('/dev/ttyUSB3', undefined, replPort);
    expect(harness.connectAtMock).toHaveBeenCalledTimes(1);
    expect(harness.connectAtMock).toHaveBeenCalledWith('/dev/ttyUSB1', undefined, atPort);
    expect(logs.some((l) => l.includes('Connected REPL'))).toBe(true);
    expect(logs.some((l) => l.includes('Connected AT'))).toBe(true);

    monitor.dispose();
    harness.dispose();
  });

  it('does not auto-connect when device identity (VID/PID/SN) does not match', async () => {
    const harness = createFakeManager();
    harness.setLastReplRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });

    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: vi.fn() },
      {
        listPorts: vi.fn(async () => [
          {
            path: '/dev/ttyUSB3',
            vendorId: '2c7c',
            productId: '6002',
            serialNumber: 'DIFFERENT_SN',
          },
        ]),
      },
    );

    await monitor.refreshPorts();

    expect(harness.connectReplMock).not.toHaveBeenCalled();

    monitor.dispose();
    harness.dispose();
  });

  it('records failure in memory, stops retrying, and clears failure after a successful connection', async () => {
    const harness = createFakeManager();
    harness.setLastReplRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });

    harness.connectReplMock.mockRejectedValueOnce(new Error('Permission denied'));

    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: vi.fn() },
      { listPorts: vi.fn(async () => [replPort]) },
    );

    // First refresh fails -> marks REPL as failed in memory
    await monitor.refreshPorts();
    expect(harness.connectReplMock).toHaveBeenCalledTimes(1);
    expect(monitor.hasAutoConnectFailed('repl')).toBe(true);

    // Second refresh skips REPL because it already failed
    await monitor.refreshPorts();
    expect(harness.connectReplMock).toHaveBeenCalledTimes(1);

    // Simulate a successful manual connection -> clears failure record
    harness.emitConnect({ role: 'repl', portPath: '/dev/ttyUSB3' });
    expect(monitor.hasAutoConnectFailed('repl')).toBe(false);

    // Unexpected disconnect -> next refresh attempts auto-connect again
    harness.emitDisconnect({ role: 'repl', portPath: '/dev/ttyUSB3', byUser: false });
    await monitor.refreshPorts();
    expect(harness.connectReplMock).toHaveBeenCalledTimes(2);

    monitor.dispose();
    harness.dispose();
  });

  it('pauses auto-connect on user-initiated disconnect until next successful connection', async () => {
    const harness = createFakeManager();
    harness.setLastReplRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });
    harness.setReplConnected('/dev/ttyUSB3');

    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: vi.fn() },
      { listPorts: vi.fn(async () => [replPort]) },
    );

    // User manually disconnects
    harness.emitDisconnect({ role: 'repl', portPath: '/dev/ttyUSB3', byUser: true });
    expect(monitor.isPausedByUserDisconnect('repl')).toBe(true);

    // Refresh should NOT immediately reconnect
    await monitor.refreshPorts();
    expect(harness.connectReplMock).not.toHaveBeenCalled();

    // User manually connects again -> clears pause
    harness.emitConnect({ role: 'repl', portPath: '/dev/ttyUSB3' });
    expect(monitor.isPausedByUserDisconnect('repl')).toBe(false);

    // Subsequent unexpected disconnect allows auto-connect again
    harness.emitDisconnect({ role: 'repl', portPath: '/dev/ttyUSB3', byUser: false });
    await monitor.refreshPorts();
    expect(harness.connectReplMock).toHaveBeenCalledTimes(1);

    monitor.dispose();
    harness.dispose();
  });

  it('never steals a port already connected under the other role', async () => {
    const harness = createFakeManager();
    harness.setReplConnected('/dev/ttyUSB3');
    harness.setLastAtRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });

    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: vi.fn() },
      { listPorts: vi.fn(async () => [replPort]) },
    );

    await monitor.refreshPorts();
    expect(harness.connectAtMock).not.toHaveBeenCalled();

    monitor.dispose();
    harness.dispose();
  });

  it('runs periodic refresh only while disconnected and stops once connected', async () => {
    const harness = createFakeManager({
      autoRefreshPorts: true,
      autoRefreshIntervalMs: 2000,
    });
    harness.setLastReplRecord({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: 'SN001',
    });

    let availablePorts: SerialPortInfo[] = [];
    const listPorts = vi.fn(async () => availablePorts);

    const monitor = new PortMonitor(
      harness.adapter,
      { appendLine: vi.fn() },
      { listPorts },
    );

    await monitor.start();
    expect(listPorts).toHaveBeenCalledTimes(1);
    expect(monitor.shouldAutoRefresh()).toBe(true);

    // Advance 2000ms -> second poll while still disconnected
    await vi.advanceTimersByTimeAsync(2000);
    expect(listPorts).toHaveBeenCalledTimes(2);

    // Device plugs in -> next poll connects REPL and stops timer (AT has no remembered record)
    availablePorts = [replPort];
    await vi.advanceTimersByTimeAsync(2000);
    expect(listPorts).toHaveBeenCalledTimes(3);
    expect(harness.adapter.isReplConnected).toBe(true);
    expect(monitor.shouldAutoRefresh()).toBe(false);

    // Further time advances do not poll while connected
    await vi.advanceTimersByTimeAsync(10000);
    expect(listPorts).toHaveBeenCalledTimes(3);

    monitor.dispose();
    harness.dispose();
  });

  it('prompts once per session and handles Enable, Configure Interval, and Dont Ask Again', async () => {
    // Case 1: Enable
    {
      const harness = createFakeManager({ autoRefreshPorts: false, promptAutoRefreshPorts: true });
      const updateSetting = vi.fn(async (key: string, value: unknown) => {
        if (key === 'autoRefreshPorts') {
          harness.settings.autoRefreshPorts = Boolean(value);
        }
      });
      const showInformationMessage = vi.fn(async () => 'Enable');
      const deps: PortMonitorDependencies = {
        listPorts: vi.fn(async () => []),
        showInformationMessage,
        updateSetting,
      };
      const monitor = new PortMonitor(harness.adapter, { appendLine: vi.fn() }, deps);

      await monitor.maybePromptAutoRefresh();
      await monitor.maybePromptAutoRefresh(); // second call in same session is ignored

      expect(showInformationMessage).toHaveBeenCalledTimes(1);
      expect(updateSetting).toHaveBeenCalledWith('autoRefreshPorts', true);
      expect(monitor.shouldAutoRefresh()).toBe(true);

      monitor.dispose();
      harness.dispose();
    }

    // Case 2: Configure Interval
    {
      const harness = createFakeManager({ autoRefreshPorts: false, promptAutoRefreshPorts: true });
      const updateSetting = vi.fn(async () => {});
      const showInformationMessage = vi.fn(async () => 'Configure Interval');
      const showInputBox = vi.fn(async () => '3000');
      const monitor = new PortMonitor(
        harness.adapter,
        { appendLine: vi.fn() },
        {
          listPorts: vi.fn(async () => []),
          showInformationMessage,
          showInputBox,
          updateSetting,
        },
      );

      await monitor.maybePromptAutoRefresh();

      expect(showInputBox).toHaveBeenCalledTimes(1);
      expect(updateSetting).toHaveBeenCalledWith('autoRefreshIntervalMs', 3000);
      expect(updateSetting).toHaveBeenCalledWith('autoRefreshPorts', true);

      monitor.dispose();
      harness.dispose();
    }

    // Case 3: Don't Ask Again
    {
      const harness = createFakeManager({ autoRefreshPorts: false, promptAutoRefreshPorts: true });
      const updateSetting = vi.fn(async () => {});
      const showInformationMessage = vi.fn(async () => "Don't Ask Again");
      const monitor = new PortMonitor(
        harness.adapter,
        { appendLine: vi.fn() },
        {
          listPorts: vi.fn(async () => []),
          showInformationMessage,
          updateSetting,
        },
      );

      await monitor.maybePromptAutoRefresh();

      expect(updateSetting).toHaveBeenCalledWith('promptAutoRefreshPorts', false);

      monitor.dispose();
      harness.dispose();
    }

    // Case 4: Prompt suppressed when promptAutoRefreshPorts is false
    {
      const harness = createFakeManager({ autoRefreshPorts: false, promptAutoRefreshPorts: false });
      const showInformationMessage = vi.fn(async () => 'Enable');
      const monitor = new PortMonitor(
        harness.adapter,
        { appendLine: vi.fn() },
        {
          listPorts: vi.fn(async () => []),
          showInformationMessage,
        },
      );

      await monitor.maybePromptAutoRefresh();
      expect(showInformationMessage).not.toHaveBeenCalled();

      monitor.dispose();
      harness.dispose();
    }
  });
});

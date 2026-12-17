import { describe, expect, it, vi } from 'vitest';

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

  class MockTreeItem {
    public label: string;
    public collapsibleState: number;
    public tooltip?: string;
    public description?: string;
    public contextValue?: string;
    public iconPath?: unknown;
    public command?: unknown;

    constructor(label: string, collapsibleState: number) {
      this.label = label;
      this.collapsibleState = collapsibleState;
    }
  }

  class MockThemeIcon {
    public readonly id: string;
    public static readonly Folder = new MockThemeIcon('folder');
    public static readonly File = new MockThemeIcon('file');

    constructor(id: string) {
      this.id = id;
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
    TreeItem: MockTreeItem,
    TreeItemCollapsibleState: {
      None: 0,
      Collapsed: 1,
      Expanded: 2,
    },
    ThemeIcon: MockThemeIcon,
    window: {
      showErrorMessage: vi.fn(),
    },
  };
});

import * as vscode from 'vscode';
import type { DeviceFsClient } from '../../src/core/deviceFsClient.js';
import type { DeviceFileEntry } from '../../src/core/types.js';
import type { ConnectionManager } from '../../src/vscode/connectionManager.js';
import { DeviceFsTreeProvider } from '../../src/vscode/views/deviceFsTreeProvider.js';

describe('DeviceFsTreeProvider', () => {
  it('deduplicates concurrent listDir calls for the same directory', async () => {
    const changeEmitter = new vscode.EventEmitter<void>();
    let resolveList!: (entries: DeviceFileEntry[]) => void;
    const listDir = vi.fn(
      () =>
        new Promise<DeviceFileEntry[]>((resolve) => {
          resolveList = resolve;
        }),
    );
    const fsClient = { listDir } as unknown as DeviceFsClient;

    const manager = {
      onDidChangeConnection: changeEmitter.event,
      getSettings: () => ({ defaultRemoteRoot: '/usr' }),
      getFsClient: () => fsClient,
      isReplConnected: true,
    } as unknown as ConnectionManager;

    const provider = new DeviceFsTreeProvider(manager);

    const p1 = provider.getChildren();
    const p2 = provider.getChildren();

    expect(listDir).toHaveBeenCalledTimes(1);

    resolveList([{ name: 'main.py', path: '/usr/main.py', type: 'file', size: 128 }]);
    const [items1, items2] = await Promise.all([p1, p2]);

    expect(items1).toHaveLength(1);
    expect(items2).toHaveLength(1);
    expect(items1[0].entry.path).toBe('/usr/main.py');

    // Subsequent call after completion triggers a fresh listDir
    listDir.mockResolvedValueOnce([{ name: 'boot.py', path: '/usr/boot.py', type: 'file', size: 64 }]);
    const items3 = await provider.getChildren();
    expect(listDir).toHaveBeenCalledTimes(2);
    expect(items3[0].entry.path).toBe('/usr/boot.py');

    provider.dispose();
    changeEmitter.dispose();
  });
});

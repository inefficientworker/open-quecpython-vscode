import { describe, expect, it, vi } from 'vitest';

const registeredCommands = new Set<string>();
const registeredTools = new Set<string>();

vi.mock('../../src/core/transport/nodeSerialTransport.js', () => ({
  NodeSerialTransport: {
    listPorts: vi.fn(async () => []),
  },
}));

vi.mock('vscode', () => {
  class MockEventEmitter<T> {
    private readonly listeners = new Set<(value: T) => void>();
    public readonly event = (listener: (value: T) => void) => {
      this.listeners.add(listener);
      return {
        dispose: () => {
          this.listeners.delete(listener);
        },
      };
    };
    public fire(value: T): void {
      for (const listener of Array.from(this.listeners)) {
        listener(value);
      }
    }
    public dispose(): void {
      this.listeners.clear();
    }
  }

  class MockThemeIcon {
    constructor(public readonly id: string) {}
  }

  class MockTreeItem {
    public description?: string;
    public tooltip?: string;
    public iconPath?: unknown;
    public command?: unknown;
    public contextValue?: string;
    constructor(
      public readonly label: string,
      public readonly collapsibleState?: number,
    ) {}
  }

  return {
    EventEmitter: MockEventEmitter,
    ThemeIcon: MockThemeIcon,
    TreeItem: MockTreeItem,
    TreeItemCollapsibleState: {
      None: 0,
      Collapsed: 1,
      Expanded: 2,
    },
    StatusBarAlignment: {
      Left: 1,
      Right: 2,
    },
    ConfigurationTarget: {
      Global: 1,
      Workspace: 2,
      WorkspaceFolder: 3,
    },
    l10n: {
      t: (message: string) => message,
    },
    commands: {
      registerCommand: vi.fn((command: string) => {
        if (registeredCommands.has(command)) {
          throw new Error(`Command '${command}' already exists`);
        }
        registeredCommands.add(command);
        return { dispose: vi.fn() };
      }),
      executeCommand: vi.fn(async () => undefined),
    },
    lm: {
      registerTool: vi.fn((name: string) => {
        if (registeredTools.has(name)) {
          throw new Error(`Tool '${name}' is already registered`);
        }
        registeredTools.add(name);
        return { dispose: vi.fn() };
      }),
    },
    window: {
      createOutputChannel: vi.fn(() => ({
        append: vi.fn(),
        appendLine: vi.fn(),
        show: vi.fn(),
        dispose: vi.fn(),
      })),
      createTreeView: vi.fn(() => ({
        visible: false,
        description: '',
        onDidChangeVisibility: vi.fn(() => ({ dispose: vi.fn() })),
        dispose: vi.fn(),
      })),
      createStatusBarItem: vi.fn(() => ({
        text: '',
        tooltip: '',
        command: '',
        show: vi.fn(),
        hide: vi.fn(),
        dispose: vi.fn(),
      })),
      onDidCloseTerminal: vi.fn(() => ({ dispose: vi.fn() })),
      showInformationMessage: vi.fn(async () => undefined),
      showWarningMessage: vi.fn(async () => undefined),
      showErrorMessage: vi.fn(async () => undefined),
    },
    workspace: {
      workspaceFolders: [],
      getConfiguration: vi.fn(() => ({
        get: vi.fn((_key: string, defaultValue?: unknown) => defaultValue),
        inspect: vi.fn(() => ({})),
        update: vi.fn(async () => undefined),
      })),
      onDidChangeConfiguration: vi.fn(() => ({ dispose: vi.fn() })),
      registerTextDocumentContentProvider: vi.fn(() => ({ dispose: vi.fn() })),
    },
  };
});

import type * as vscode from 'vscode';
import { activate } from '../../src/extension.js';

describe('extension activation', () => {
  it('activates cleanly without duplicate command or language model tool registration', () => {
    registeredCommands.clear();
    registeredTools.clear();

    const subscriptions: Array<{ dispose: () => void }> = [];
    const context = {
      extensionPath: '/nonexistent/extension/path',
      subscriptions,
      globalState: {
        get: vi.fn(() => undefined),
        update: vi.fn(async () => undefined),
      },
      workspaceState: {
        get: vi.fn(() => undefined),
        update: vi.fn(async () => undefined),
      },
    } as unknown as vscode.ExtensionContext;

    expect(() => activate(context)).not.toThrow();

    expect(registeredCommands.has('openQuecPython.configureStubs')).toBe(true);
    expect(registeredCommands.has('openQuecPython.initProject')).toBe(true);
    expect(registeredTools.size).toBe(10);
    expect(registeredTools.has('quecpython_list_ports')).toBe(true);

    for (const sub of subscriptions) {
      sub.dispose();
    }
  });
});

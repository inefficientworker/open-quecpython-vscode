import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

type ConfigTarget = 1 | 2 | 3;

interface MockConfigState {
  globalValues: Record<string, unknown>;
  workspaceValues: Record<string, unknown>;
  folderValues: Map<string, Record<string, unknown>>;
  workspaceFolders: Array<{ uri: { fsPath: string } }>;
  infoMessages: string[];
  errorMessages: string[];
}

const state: MockConfigState = {
  globalValues: {},
  workspaceValues: {},
  folderValues: new Map(),
  workspaceFolders: [],
  infoMessages: [],
  errorMessages: [],
};

vi.mock('vscode', () => {
  const formatL10n = (message: string, ...args: unknown[]): string => {
    let result = message;
    for (let i = 0; i < args.length; i += 1) {
      result = result.split(`{${i}}`).join(String(args[i]));
    }
    return result;
  };

  return {
    ConfigurationTarget: {
      Global: 1,
      Workspace: 2,
      WorkspaceFolder: 3,
    },
    l10n: {
      t: formatL10n,
    },
    window: {
      showInformationMessage: vi.fn((msg: string) => {
        state.infoMessages.push(msg);
        return Promise.resolve(undefined);
      }),
      showErrorMessage: vi.fn((msg: string) => {
        state.errorMessages.push(msg);
        return Promise.resolve(undefined);
      }),
      showWarningMessage: vi.fn(() => Promise.resolve(undefined)),
    },
    workspace: {
      get workspaceFolders() {
        return state.workspaceFolders;
      },
      getConfiguration: vi.fn((section: string, scope?: { fsPath?: string }) => {
        const prefix = section ? `${section}.` : '';
        const folderMap = scope?.fsPath ? state.folderValues.get(scope.fsPath) : undefined;

        return {
          inspect: (key: string) => {
            const fullKey = `${prefix}${key}`;
            return {
              globalValue: state.globalValues[fullKey],
              workspaceValue: state.workspaceValues[fullKey],
              workspaceFolderValue: folderMap?.[fullKey],
            };
          },
          update: vi.fn(async (key: string, value: unknown, target: ConfigTarget) => {
            const fullKey = `${prefix}${key}`;
            if (target === 1) {
              state.globalValues[fullKey] = value;
            } else if (target === 2) {
              state.workspaceValues[fullKey] = value;
            } else if (target === 3 && scope?.fsPath) {
              const existing = state.folderValues.get(scope.fsPath) ?? {};
              existing[fullKey] = value;
              state.folderValues.set(scope.fsPath, existing);
            }
          }),
        };
      }),
    },
  };
});

import type * as vscode from 'vscode';
import {
  configureStubs,
  isManagedQuecPythonStubsPath,
  refreshConfiguredStubs,
} from '../../src/vscode/projectScaffolder.js';

const tempDirs: string[] = [];

async function createTempExtensionRoot(name = 'inefficientworker.open-quecpython-vscode-0.2.1'): Promise<{
  extensionPath: string;
  stubsDir: string;
}> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'quecpython-stubs-test-'));
  tempDirs.push(base);
  const extensionPath = path.join(base, name);
  const stubsDir = path.join(extensionPath, 'stubs', 'quecpython');
  await fs.mkdir(stubsDir, { recursive: true });
  return { extensionPath, stubsDir };
}

function resetState() {
  state.globalValues = {};
  state.workspaceValues = {};
  state.folderValues.clear();
  state.workspaceFolders = [];
  state.infoMessages = [];
  state.errorMessages = [];
}

afterEach(async () => {
  resetState();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('projectScaffolder stub management', () => {
  it('identifies managed extension stub paths without matching unrelated user paths', () => {
    const current = '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.2.1/stubs/quecpython';

    expect(
      isManagedQuecPythonStubsPath(
        '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.1.4/stubs/quecpython',
        current,
      ),
    ).toBe(true);
    expect(
      isManagedQuecPythonStubsPath(
        'C:\\Users\\dev\\.vscode\\extensions\\inefficientworker.open-quecpython-vscode-0.2.0\\stubs\\quecpython',
        current,
      ),
    ).toBe(true);
    expect(
      isManagedQuecPythonStubsPath('/workspace/open-quecpython-vscode/stubs/quecpython', current),
    ).toBe(true);

    expect(isManagedQuecPythonStubsPath('/home/user/quecpython-stubs-0.2.0', current)).toBe(false);
    expect(isManagedQuecPythonStubsPath('/home/user/project/typings', current)).toBe(false);
  });

  it('configureStubs replaces stale extension stub paths and preserves custom extraPaths', async () => {
    const { extensionPath, stubsDir } = await createTempExtensionRoot();
    state.workspaceFolders = [{ uri: { fsPath: '/workspace/app' } }];
    state.workspaceValues['python.analysis.extraPaths'] = [
      './lib',
      '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.1.4/stubs/quecpython',
      '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.2.0/stubs/quecpython',
      './shared',
    ];

    const result = await configureStubs({ extensionPath } as vscode.ExtensionContext);

    expect(result).toBe(stubsDir);
    expect(state.workspaceValues['python.analysis.extraPaths']).toEqual([
      './lib',
      stubsDir,
      './shared',
    ]);
    expect(state.workspaceValues['python.analysis.diagnosticSeverityOverrides']).toEqual({
      reportMissingModuleSource: 'none',
    });
  });

  it('refreshConfiguredStubs upgrades stale paths across workspace, global, and folder scopes', async () => {
    const { extensionPath, stubsDir } = await createTempExtensionRoot();
    state.workspaceFolders = [{ uri: { fsPath: '/workspace/app' } }];
    state.globalValues['python.analysis.extraPaths'] = [
      '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.1.4/stubs/quecpython',
    ];
    state.workspaceValues['python.analysis.extraPaths'] = [
      './src',
      '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.1.4/stubs/quecpython',
    ];
    state.folderValues.set('/workspace/app', {
      'python.analysis.extraPaths': [
        '/home/user/.vscode/extensions/inefficientworker.open-quecpython-vscode-0.1.3/stubs/quecpython',
      ],
    });

    const updated = await refreshConfiguredStubs({ extensionPath } as vscode.ExtensionContext);

    expect(updated).toBe(true);
    expect(state.globalValues['python.analysis.extraPaths']).toEqual([stubsDir]);
    expect(state.workspaceValues['python.analysis.extraPaths']).toEqual(['./src', stubsDir]);
    expect(state.folderValues.get('/workspace/app')?.['python.analysis.extraPaths']).toEqual([
      stubsDir,
    ]);
  });

  it('refreshConfiguredStubs does not modify workspaces without existing QuecPython stubs', async () => {
    const { extensionPath } = await createTempExtensionRoot();
    state.workspaceFolders = [{ uri: { fsPath: '/workspace/other-python-project' } }];
    state.workspaceValues['python.analysis.extraPaths'] = ['./src'];

    const updated = await refreshConfiguredStubs({ extensionPath } as vscode.ExtensionContext);

    expect(updated).toBe(false);
    expect(state.workspaceValues['python.analysis.extraPaths']).toEqual(['./src']);
  });
});

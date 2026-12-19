import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';

const STARTER_MAIN_PY = `import log
import utime

log.basicConfig(level=log.INFO)
app_log = log.getLogger("app")


def main():
    app_log.info("QuecPython application started")
    for i in range(5):
        app_log.info("Heartbeat %d", i + 1)
        utime.sleep(1)


if __name__ == "__main__":
    main()
`;

const STARTER_IGNORE = `# Files and directories excluded when syncing workspace to /usr
.git/
.vscode/
__pycache__/
.venv/
venv/
node_modules/
*.pyc
*.pyo
.DS_Store
quecpython.json
`;

function normalizeComparablePath(p: string): string {
  const normalized = path.normalize(p).split('\\').join('/');
  const trimmed =
    normalized.endsWith('/') && normalized.length > 1
      ? normalized.slice(0, -1)
      : normalized;
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

export function isManagedQuecPythonStubsPath(
  candidatePath: string,
  currentStubsDir: string,
): boolean {
  const normalizedCandidate = normalizeComparablePath(candidatePath);
  const normalizedCurrent = normalizeComparablePath(currentStubsDir);
  if (normalizedCandidate === normalizedCurrent) {
    return true;
  }

  const segments = normalizedCandidate.split('/').filter((segment) => segment.length > 0);
  if (segments.length < 3) {
    return false;
  }

  const last = segments[segments.length - 1].toLowerCase();
  const secondLast = segments[segments.length - 2].toLowerCase();
  const extDir = segments[segments.length - 3].toLowerCase();

  if (last !== 'quecpython' || secondLast !== 'stubs') {
    return false;
  }

  return (
    extDir === 'inefficientworker.open-quecpython-vscode' ||
    extDir.startsWith('inefficientworker.open-quecpython-vscode-') ||
    extDir === 'open-quecpython-vscode' ||
    extDir.startsWith('open-quecpython-vscode-')
  );
}

function syncManagedStubPaths(
  existingPaths: readonly string[],
  stubsDir: string,
  addIfMissing: boolean,
): { updated: string[]; changed: boolean; hadManagedPath: boolean } {
  const updated: string[] = [];
  let insertedCurrent = false;
  let hadManagedPath = false;

  for (const existing of existingPaths) {
    if (isManagedQuecPythonStubsPath(existing, stubsDir)) {
      hadManagedPath = true;
      if (!insertedCurrent) {
        updated.push(stubsDir);
        insertedCurrent = true;
      }
      continue;
    }
    updated.push(existing);
  }

  if (!insertedCurrent && addIfMissing) {
    updated.push(stubsDir);
  }

  const changed =
    updated.length !== existingPaths.length ||
    updated.some((entry, idx) => entry !== existingPaths[idx]);

  return { updated, changed, hadManagedPath };
}

async function resolveBundledStubsDir(
  context: vscode.ExtensionContext,
): Promise<string | undefined> {
  const stubsDir = path.join(context.extensionPath, 'stubs', 'quecpython');
  try {
    const stat = await fs.stat(stubsDir);
    if (!stat.isDirectory()) {
      return undefined;
    }
    return stubsDir;
  } catch {
    return undefined;
  }
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function refreshConfiguredStubs(
  context: vscode.ExtensionContext,
): Promise<boolean> {
  const stubsDir = await resolveBundledStubsDir(context);
  if (!stubsDir) {
    return false;
  }

  let updatedAny = false;
  const rootConfig = vscode.workspace.getConfiguration('python');
  const inspectedRoot = rootConfig.inspect<string[]>('analysis.extraPaths');

  if (Array.isArray(inspectedRoot?.globalValue)) {
    const res = syncManagedStubPaths(inspectedRoot.globalValue, stubsDir, false);
    if (res.hadManagedPath && res.changed) {
      await rootConfig.update(
        'analysis.extraPaths',
        res.updated,
        vscode.ConfigurationTarget.Global,
      );
      updatedAny = true;
    }
  }

  if (Array.isArray(inspectedRoot?.workspaceValue)) {
    const res = syncManagedStubPaths(inspectedRoot.workspaceValue, stubsDir, false);
    if (res.hadManagedPath && res.changed) {
      await rootConfig.update(
        'analysis.extraPaths',
        res.updated,
        vscode.ConfigurationTarget.Workspace,
      );
      updatedAny = true;
    }
  }

  for (const folder of vscode.workspace.workspaceFolders ?? []) {
    const folderConfig = vscode.workspace.getConfiguration('python', folder.uri);
    const inspectedFolder = folderConfig.inspect<string[]>('analysis.extraPaths');
    if (Array.isArray(inspectedFolder?.workspaceFolderValue)) {
      const res = syncManagedStubPaths(inspectedFolder.workspaceFolderValue, stubsDir, false);
      if (res.hadManagedPath && res.changed) {
        await folderConfig.update(
          'analysis.extraPaths',
          res.updated,
          vscode.ConfigurationTarget.WorkspaceFolder,
        );
        updatedAny = true;
      }
    }
  }

  return updatedAny;
}

export async function configureStubs(context: vscode.ExtensionContext): Promise<string | undefined> {
  const expectedStubsDir = path.join(context.extensionPath, 'stubs', 'quecpython');
  const stubsDir = await resolveBundledStubsDir(context);
  if (!stubsDir) {
    void vscode.window.showErrorMessage(
      vscode.l10n.t('QuecPython stubs directory was not found at {0}.', expectedStubsDir),
    );
    return undefined;
  }

  const pythonConfig = vscode.workspace.getConfiguration('python');
  const targetScope = vscode.workspace.workspaceFolders?.length
    ? vscode.ConfigurationTarget.Workspace
    : vscode.ConfigurationTarget.Global;
  const inspectedPaths = pythonConfig.inspect<string[]>('analysis.extraPaths');
  const scopedPaths =
    targetScope === vscode.ConfigurationTarget.Workspace
      ? inspectedPaths?.workspaceValue
      : inspectedPaths?.globalValue;
  const currentPaths = Array.isArray(scopedPaths) ? scopedPaths : [];

  const { updated, changed } = syncManagedStubPaths(currentPaths, stubsDir, true);
  if (changed) {
    await pythonConfig.update('analysis.extraPaths', updated, targetScope);
  }

  const inspectedOverrides = pythonConfig.inspect<Record<string, unknown>>(
    'analysis.diagnosticSeverityOverrides',
  );
  const scopeOverrides =
    targetScope === vscode.ConfigurationTarget.Workspace
      ? inspectedOverrides?.workspaceValue
      : inspectedOverrides?.globalValue;
  const existingOverrides =
    scopeOverrides && typeof scopeOverrides === 'object' && !Array.isArray(scopeOverrides)
      ? scopeOverrides
      : {};

  if (!Object.hasOwn(existingOverrides, 'reportMissingModuleSource')) {
    await pythonConfig.update(
      'analysis.diagnosticSeverityOverrides',
      {
        ...existingOverrides,
        reportMissingModuleSource: 'none',
      },
      targetScope,
    );
  }

  void vscode.window.showInformationMessage(
    vscode.l10n.t('Configured Pylance/Pyright IntelliSense stubs: {0}', stubsDir),
  );
  return stubsDir;
}

export async function initProject(context: vscode.ExtensionContext): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    void vscode.window.showWarningMessage(
      vscode.l10n.t('Open a folder or workspace first before initializing a QuecPython project.'),
    );
    return;
  }

  let targetFolder = folders[0];
  if (folders.length > 1) {
    const picked = await vscode.window.showWorkspaceFolderPick({
      placeHolder: vscode.l10n.t(
        'Select workspace folder to initialize as a QuecPython project',
      ),
    });
    if (!picked) {
      return;
    }
    targetFolder = picked;
  }

  const rootDir = targetFolder.uri.fsPath;
  const mainPyPath = path.join(rootDir, 'main.py');
  const ignorePath = path.join(rootDir, '.quecpythonignore');

  if (!(await fileExists(mainPyPath))) {
    await fs.writeFile(mainPyPath, STARTER_MAIN_PY, 'utf8');
  } else {
    const keepLabel = vscode.l10n.t('Keep existing main.py');
    const overwriteLabel = vscode.l10n.t('Overwrite main.py');
    const choice = await vscode.window.showQuickPick([keepLabel, overwriteLabel], {
      placeHolder: vscode.l10n.t('main.py already exists in this workspace'),
    });
    if (choice === overwriteLabel) {
      await fs.writeFile(mainPyPath, STARTER_MAIN_PY, 'utf8');
    }
  }

  if (!(await fileExists(ignorePath))) {
    await fs.writeFile(ignorePath, STARTER_IGNORE, 'utf8');
  }

  await configureStubs(context);

  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(mainPyPath));
  await vscode.window.showTextDocument(doc);
  void vscode.window.showInformationMessage(vscode.l10n.t('QuecPython project initialized.'));
}

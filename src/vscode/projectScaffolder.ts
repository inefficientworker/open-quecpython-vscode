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
  return normalized.endsWith('/') && normalized.length > 1
    ? normalized.slice(0, -1)
    : normalized;
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function configureStubs(context: vscode.ExtensionContext): Promise<string | undefined> {
  const stubsDir = path.join(context.extensionPath, 'stubs', 'quecpython');
  try {
    const stat = await fs.stat(stubsDir);
    if (!stat.isDirectory()) {
      throw new Error('Not a directory');
    }
  } catch {
    void vscode.window.showErrorMessage(
      vscode.l10n.t('QuecPython stubs directory was not found at {0}.', stubsDir),
    );
    return undefined;
  }

  const pythonConfig = vscode.workspace.getConfiguration('python');
  const currentPaths = pythonConfig.get<string[]>('analysis.extraPaths', []);
  const targetNormalized = normalizeComparablePath(stubsDir);
  const targetScope = vscode.workspace.workspaceFolders?.length
    ? vscode.ConfigurationTarget.Workspace
    : vscode.ConfigurationTarget.Global;

  const alreadyIncluded = currentPaths.some(
    (existing) => normalizeComparablePath(existing) === targetNormalized,
  );

  if (!alreadyIncluded) {
    const updated = [...currentPaths, stubsDir];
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

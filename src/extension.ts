import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { COMMON_AT_COMMANDS } from './core/atClient.js';
import {
  basenameRemote,
  dirnameRemote,
  joinRemotePath,
  normalizeRemotePath,
} from './core/deviceFsClient.js';
import { classifyAndSortPorts } from './core/quectelUsb.js';
import { planWorkspaceSync } from './core/syncPlanner.js';
import { NodeSerialTransport } from './core/transport/nodeSerialTransport.js';
import { ReplExecutionResult, SerialPortInfo } from './core/types.js';
import { ConnectionManager } from './vscode/connectionManager.js';
import { PortMonitor } from './vscode/portMonitor.js';
import {
  configureStubs,
  initProject,
  refreshConfiguredStubs,
} from './vscode/projectScaffolder.js';
import { StatusBarController } from './vscode/statusBar.js';
import { registerLanguageModelTools } from './vscode/tools/languageModelTools.js';
import { AtTerminalManager } from './vscode/terminals/atTerminal.js';
import { ReplTerminalManager } from './vscode/terminals/replTerminal.js';
import {
  DeviceFsTreeItem,
  DeviceFsTreeProvider,
} from './vscode/views/deviceFsTreeProvider.js';
import {
  DevicePortTreeItem,
  DevicesTreeProvider,
} from './vscode/views/devicesTreeProvider.js';
import { QuickActionsTreeProvider } from './vscode/views/quickActionsTreeProvider.js';

const DEVICE_PREVIEW_SCHEME = 'quecpython-device';

class DevicePreviewProvider implements vscode.TextDocumentContentProvider, vscode.Disposable {
  private readonly contents = new Map<string, string>();
  private readonly changeEmitter = new vscode.EventEmitter<vscode.Uri>();
  public readonly onDidChange = this.changeEmitter.event;

  public setContent(remotePath: string, text: string): vscode.Uri {
    const normalized = normalizeRemotePath(remotePath);
    this.contents.set(normalized, text);
    const uri = vscode.Uri.from({ scheme: DEVICE_PREVIEW_SCHEME, path: normalized });
    this.changeEmitter.fire(uri);
    return uri;
  }

  public provideTextDocumentContent(uri: vscode.Uri): string {
    return this.contents.get(uri.path) ?? '';
  }

  public dispose(): void {
    this.changeEmitter.dispose();
    this.contents.clear();
  }
}

function localizeAtPresetDescription(command: string, fallback: string): string {
  switch (command) {
    case 'AT':
      return vscode.l10n.t('Check AT port responsiveness');
    case 'ATI':
      return vscode.l10n.t('Module manufacturer, model & revision');
    case 'AT+QVERSION':
      return vscode.l10n.t('Quectel firmware version details');
    case 'AT+GMR':
      return vscode.l10n.t('Firmware revision string');
    case 'AT+CGSN':
      return vscode.l10n.t('Query IMEI');
    case 'AT+CPIN?':
      return vscode.l10n.t('Check SIM card PIN status');
    case 'AT+QCCID':
      return vscode.l10n.t('Read SIM ICCID');
    case 'AT+CSQ':
      return vscode.l10n.t('Signal quality (RSSI, BER)');
    case 'AT+CREG?':
      return vscode.l10n.t('CS network registration status');
    case 'AT+CEREG?':
      return vscode.l10n.t('LTE/EPS network registration status');
    case 'AT+CGATT?':
      return vscode.l10n.t('PS attach status');
    case 'AT+COPS?':
      return vscode.l10n.t('Current operator selection');
    case 'AT+CGPADDR':
      return vscode.l10n.t('Show PDP context IP addresses');
    case 'AT+CFUN?':
      return vscode.l10n.t('Query phone functionality level');
    case 'AT+CFUN=1,1':
      return vscode.l10n.t('Reboot module');
    default:
      return fallback;
  }
}

function localizePortRoleLabel(roleLabel: string): string {
  switch (roleLabel) {
    case 'Quectel Serial':
      return vscode.l10n.t('Quectel Serial');
    case 'Serial':
      return vscode.l10n.t('Serial');
    default:
      return roleLabel;
  }
}

function isLikelyBinary(bytes: Uint8Array): boolean {
  const checkLen = Math.min(bytes.byteLength, 512);
  for (let i = 0; i < checkLen; i += 1) {
    if (bytes[i] === 0) {
      return true;
    }
  }
  return false;
}

async function runScriptWithProgress(
  outputChannel: vscode.OutputChannel,
  label: string,
  progressTitle: string,
  runner: (options: {
    timeoutMs: number;
    signal: AbortSignal;
    onStdout: (chunk: string) => void;
  }) => Promise<ReplExecutionResult>,
): Promise<void> {
  let streamedAny = false;

  outputChannel.appendLine(`--- ${label} ---`);
  outputChannel.show(true);

  try {
    const result = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: progressTitle,
        cancellable: true,
      },
      async (_progress, token) => {
        const controller = new AbortController();
        const sub = token.onCancellationRequested(() => {
          controller.abort();
        });
        try {
          return await runner({
            timeoutMs: 0,
            signal: controller.signal,
            onStdout: (chunk) => {
              streamedAny = true;
              outputChannel.append(chunk);
            },
          });
        } finally {
          sub.dispose();
        }
      },
    );

    if (!streamedAny && result.stdout.length > 0) {
      outputChannel.appendLine(
        result.stdout.endsWith('\n') ? result.stdout.slice(0, -1) : result.stdout,
      );
    } else if (streamedAny && result.stdout.length > 0 && !result.stdout.endsWith('\n')) {
      outputChannel.append('\n');
    }
    if (result.stderr.length > 0) {
      outputChannel.appendLine('[stderr]');
      outputChannel.appendLine(
        result.stderr.endsWith('\n') ? result.stderr.slice(0, -1) : result.stderr,
      );
    }
    if (result.stdout.length === 0 && result.stderr.length === 0) {
      outputChannel.appendLine(vscode.l10n.t('(no output)'));
    }

    if (!result.success) {
      void vscode.window.showErrorMessage(
        vscode.l10n.t('Execution of {0} raised an error (see Output).', label),
      );
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      outputChannel.appendLine(`\n${vscode.l10n.t('[Cancelled by user]')}`);
      return;
    }
    const msg = err instanceof Error ? err.message : String(err);
    void vscode.window.showErrorMessage(vscode.l10n.t('Failed to run {0}: {1}', label, msg));
  }
}

async function pickSerialPort(
  role: 'repl' | 'at',
  preferredPort: string | undefined,
): Promise<string | undefined> {
  const ports = await NodeSerialTransport.listPorts();
  if (ports.length === 0) {
    void vscode.window.showWarningMessage(
      vscode.l10n.t('No serial ports detected. Check USB connection and permissions.'),
    );
    return undefined;
  }

  const classified = classifyAndSortPorts(ports);
  const items = classified.map((p) => {
    const isLast = preferredPort === p.info.path;
    const isRecommended = p.isQuectel && p.roleHint === role;
    const tag = isLast
      ? `$(history) ${vscode.l10n.t('Last used')}`
      : isRecommended
        ? `$(star-full) ${vscode.l10n.t('Recommended')}`
        : '';
    const roleLabel = localizePortRoleLabel(p.roleLabel);
    return {
      label: `${p.info.path}${p.moduleName ? ` — ${p.moduleName}` : ''}`,
      description: `[${roleLabel}]${p.interfaceNumber ? ` if${p.interfaceNumber}` : ''} ${tag}`.trim(),
      detail: [p.vendorName, p.info.serialNumber ? `SN: ${p.info.serialNumber}` : undefined]
        .filter(Boolean)
        .join(' • '),
      portPath: p.info.path,
    };
  });

  const picked = await vscode.window.showQuickPick(items, {
    placeHolder:
      role === 'repl'
        ? vscode.l10n.t('Select serial port for QuecPython REPL')
        : vscode.l10n.t('Select serial port for QuecPython AT console'),
  });
  return picked?.portPath;
}

async function ensureReplConnected(
  connectionManager: ConnectionManager,
): Promise<boolean> {
  if (connectionManager.isReplConnected) {
    return true;
  }
  const connectAction = vscode.l10n.t('Connect REPL Port');
  const choice = await vscode.window.showWarningMessage(
    vscode.l10n.t('No QuecPython REPL port is connected.'),
    connectAction,
  );
  if (choice === connectAction) {
    await vscode.commands.executeCommand('openQuecPython.connectRepl');
    return connectionManager.isReplConnected;
  }
  return false;
}

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel('Open QuecPython');
  const connectionManager = new ConnectionManager(context);
  const portMonitor = new PortMonitor(connectionManager, outputChannel);
  const devicesProvider = new DevicesTreeProvider(connectionManager, portMonitor);
  const deviceFsProvider = new DeviceFsTreeProvider(connectionManager);
  const quickActionsProvider = new QuickActionsTreeProvider();
  const replTerminalManager = new ReplTerminalManager(connectionManager);
  const atTerminalManager = new AtTerminalManager(connectionManager);
  const statusBar = new StatusBarController(connectionManager);
  const previewProvider = new DevicePreviewProvider();

  const devicesView = vscode.window.createTreeView('openQuecPython.devices', {
    treeDataProvider: devicesProvider,
  });
  const deviceFsView = vscode.window.createTreeView('openQuecPython.deviceFs', {
    treeDataProvider: deviceFsProvider,
  });
  deviceFsView.description = vscode.l10n.t('Root: {0}', deviceFsProvider.getCurrentRoot());

  const quickActionsView = vscode.window.createTreeView('openQuecPython.quickActions', {
    treeDataProvider: quickActionsProvider,
  });

  const register = (command: string, handler: (...args: unknown[]) => unknown) => {
    context.subscriptions.push(vscode.commands.registerCommand(command, handler));
  };

  register('openQuecPython.refreshPorts', async () => {
    await portMonitor.refreshPorts({ forceNotify: true });
    void portMonitor.maybePromptAutoRefresh();
  });

  register('openQuecPython.connectRepl', async (arg?: unknown) => {
    let portPath: string | undefined;
    let portInfo: SerialPortInfo | undefined;
    if (arg instanceof DevicePortTreeItem) {
      portPath = arg.classified.info.path;
      portInfo = arg.classified.info;
    } else if (typeof arg === 'string') {
      portPath = arg;
    } else {
      portPath = await pickSerialPort('repl', connectionManager.getLastReplPort());
    }

    if (!portPath) {
      return;
    }

    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Connecting QuecPython REPL ({0})...', portPath),
        },
        async () => {
          await connectionManager.connectRepl(portPath, undefined, portInfo);
        },
      );
      replTerminalManager.openOrShow(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(
        vscode.l10n.t('Failed to connect REPL ({0}): {1}', portPath, msg),
      );
    }
  });

  register('openQuecPython.disconnectRepl', async () => {
    await connectionManager.disconnectRepl();
  });

  register('openQuecPython.connectAt', async (arg?: unknown) => {
    let portPath: string | undefined;
    let portInfo: SerialPortInfo | undefined;
    if (arg instanceof DevicePortTreeItem) {
      portPath = arg.classified.info.path;
      portInfo = arg.classified.info;
    } else if (typeof arg === 'string') {
      portPath = arg;
    } else {
      portPath = await pickSerialPort('at', connectionManager.getLastAtPort());
    }

    if (!portPath) {
      return;
    }

    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Connecting QuecPython AT ({0})...', portPath),
        },
        async () => {
          await connectionManager.connectAt(portPath, undefined, portInfo);
        },
      );
      atTerminalManager.openOrShow(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(
        vscode.l10n.t('Failed to connect AT ({0}): {1}', portPath, msg),
      );
    }
  });

  register('openQuecPython.disconnectAt', async () => {
    await connectionManager.disconnectAt();
  });

  register('openQuecPython.openReplTerminal', async () => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    replTerminalManager.openOrShow(false);
  });

  register('openQuecPython.openAtTerminal', async () => {
    if (!connectionManager.isAtConnected) {
      const connectAtAction = vscode.l10n.t('Connect AT Port');
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t('No QuecPython AT port is connected.'),
        connectAtAction,
      );
      if (choice === connectAtAction) {
        await vscode.commands.executeCommand('openQuecPython.connectAt');
      }
      if (!connectionManager.isAtConnected) {
        return;
      }
    }
    atTerminalManager.openOrShow(false);
  });

  register('openQuecPython.sendAtPreset', async () => {
    if (!connectionManager.isAtConnected) {
      const connectAtAction = vscode.l10n.t('Connect AT Port');
      const choice = await vscode.window.showWarningMessage(
        vscode.l10n.t('No QuecPython AT port is connected.'),
        connectAtAction,
      );
      if (choice === connectAtAction) {
        await vscode.commands.executeCommand('openQuecPython.connectAt');
      }
      if (!connectionManager.isAtConnected) {
        return;
      }
    }

    const items = [
      ...COMMON_AT_COMMANDS.map((preset) => ({
        label: preset.label,
        description: localizeAtPresetDescription(preset.command, preset.description),
        command: preset.command,
      })),
      {
        label: `$(edit) ${vscode.l10n.t('Custom AT Command...')}`,
        description: vscode.l10n.t('Enter any AT command manually'),
        command: '__CUSTOM__',
      },
    ];

    const picked = await vscode.window.showQuickPick(items, {
      placeHolder: vscode.l10n.t('Select a Quectel AT command to send'),
    });
    if (!picked) {
      return;
    }

    let commandToSend = picked.command;
    if (commandToSend === '__CUSTOM__') {
      const input = await vscode.window.showInputBox({
        prompt: vscode.l10n.t('Enter AT command'),
        value: 'AT',
        placeHolder: vscode.l10n.t('e.g. AT+QVERSION'),
      });
      if (!input || input.trim().length === 0) {
        return;
      }
      commandToSend = input.trim();
    }

    atTerminalManager.sendPresetCommand(commandToSend);
  });

  register('openQuecPython.interruptRepl', async () => {
    const client = connectionManager.getReplClient();
    if (!client) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Connect a QuecPython REPL port first.'),
      );
      return;
    }
    await client.interrupt();
  });

  register('openQuecPython.softResetRepl', async () => {
    const client = connectionManager.getReplClient();
    if (!client) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Connect a QuecPython REPL port first.'),
      );
      return;
    }
    await client.softReset();
  });

  register('openQuecPython.runActiveFile', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Open a Python file in the editor first.'),
      );
      return;
    }
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const client = connectionManager.getReplClient();
    if (!client) {
      return;
    }

    const code = editor.document.getText();
    const fileName = path.basename(editor.document.fileName || 'script.py');
    await runScriptWithProgress(
      outputChannel,
      fileName,
      vscode.l10n.t('Running {0} on device...', fileName),
      (opts) => client.exec(code, opts),
    );
  });

  register('openQuecPython.runSelection', async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      return;
    }
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const client = connectionManager.getReplClient();
    if (!client) {
      return;
    }

    const selection = editor.selection;
    const code = selection.isEmpty
      ? editor.document.lineAt(selection.active.line).text
      : editor.document.getText(selection);
    if (code.trim().length === 0) {
      return;
    }

    await runScriptWithProgress(
      outputChannel,
      vscode.l10n.t('Selection'),
      vscode.l10n.t('Running selection on device...'),
      (opts) => client.exec(code, opts),
    );
  });

  register('openQuecPython.uploadActiveFile', async (uriArg?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    let targetUri: vscode.Uri | undefined;
    if (uriArg instanceof vscode.Uri) {
      targetUri = uriArg;
    } else if (vscode.window.activeTextEditor) {
      targetUri = vscode.window.activeTextEditor.document.uri;
    }

    if (!targetUri || targetUri.scheme !== 'file') {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Select or open a local file to upload.'),
      );
      return;
    }

    const fileName = path.basename(targetUri.fsPath);
    const defaultRemote = joinRemotePath(deviceFsProvider.getCurrentRoot(), fileName);
    const remotePath = await vscode.window.showInputBox({
      prompt: vscode.l10n.t('Remote destination path on device'),
      value: defaultRemote,
    });
    if (!remotePath || remotePath.trim().length === 0) {
      return;
    }

    try {
      const bytes = new Uint8Array(await fs.readFile(targetUri.fsPath));
      const normalizedDest = normalizeRemotePath(remotePath);
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Uploading {0} -> {1}', fileName, normalizedDest),
          cancellable: false,
        },
        async (progress) => {
          let lastPct = 0;
          await fsClient.writeFile(normalizedDest, bytes, {
            chunkSize: connectionManager.getSettings().transferChunkSize,
            onProgress: (p) => {
              if (p.percent !== undefined && p.percent > lastPct) {
                progress.report({ increment: p.percent - lastPct, message: `${p.percent}%` });
                lastPct = p.percent;
              }
            },
          });
        },
      );
      deviceFsProvider.refresh();
      void vscode.window.showInformationMessage(vscode.l10n.t('Uploaded {0}', normalizedDest));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Upload failed: {0}', msg));
    }
  });

  register('openQuecPython.syncWorkspace', async (uriArg?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    let localRoot: string | undefined;
    if (uriArg instanceof vscode.Uri && uriArg.scheme === 'file') {
      localRoot = uriArg.fsPath;
    } else {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) {
        void vscode.window.showWarningMessage(
          vscode.l10n.t('Open a workspace folder to sync.'),
        );
        return;
      }
      if (folders.length === 1) {
        localRoot = folders[0].uri.fsPath;
      } else {
        const picked = await vscode.window.showWorkspaceFolderPick({
          placeHolder: vscode.l10n.t('Select workspace folder to sync to /usr'),
        });
        localRoot = picked?.uri.fsPath;
      }
    }

    if (!localRoot) {
      return;
    }

    const settings = connectionManager.getSettings();
    const remoteRoot = '/usr';

    try {
      const plan = await planWorkspaceSync({
        localRoot,
        remoteRoot,
        ignorePatterns: settings.syncIgnorePatterns,
      });

      if (plan.totalFiles === 0 && plan.totalDirs === 0) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('Nothing to sync (all files ignored or empty folder).'),
        );
        return;
      }

      const syncNowAction = vscode.l10n.t('Sync Now');
      const confirm = await vscode.window.showInformationMessage(
        vscode.l10n.t(
          'Sync {0} file(s) and {1} folder(s) to {2}?',
          plan.totalFiles,
          plan.totalDirs,
          remoteRoot,
        ),
        { modal: true },
        syncNowAction,
      );
      if (confirm !== syncNowAction) {
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Syncing workspace to {0}...', remoteRoot),
          cancellable: true,
        },
        async (progress, token) => {
          const totalItems = plan.items.length;
          let completed = 0;
          for (const item of plan.items) {
            if (token.isCancellationRequested) {
              outputChannel.appendLine(`[sync] ${vscode.l10n.t('Cancelled by user.')}`);
              break;
            }
            if (item.type === 'mkdir') {
              progress.report({ message: `mkdir ${item.remotePath}` });
              await fsClient.mkdir(item.remotePath, true);
            } else if (item.type === 'upload' && item.localPath) {
              progress.report({ message: `${item.relativePath}` });
              const data = new Uint8Array(await fs.readFile(item.localPath));
              await fsClient.writeFile(item.remotePath, data, {
                chunkSize: settings.transferChunkSize,
                createParents: false,
              });
            }
            completed += 1;
            const inc = (1 / totalItems) * 100;
            progress.report({ increment: inc });
          }
          outputChannel.appendLine(
            `[sync] ${vscode.l10n.t('Synced {0}/{1} items to {2} ({3} ignored).', completed, totalItems, remoteRoot, plan.ignoredCount)}`,
          );
        },
      );

      deviceFsProvider.refresh();
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Workspace synced to {0} ({1} files).', remoteRoot, plan.totalFiles),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Workspace sync failed: {0}', msg));
    }
  });

  register('openQuecPython.refreshDeviceFs', () => {
    deviceFsProvider.refresh();
  });

  register('openQuecPython.toggleFsRoot', () => {
    const newRoot = deviceFsProvider.toggleRoot();
    deviceFsView.description = vscode.l10n.t('Root: {0}', newRoot);
  });

  register('openQuecPython.uploadToDeviceDir', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const targetDir =
      item instanceof DeviceFsTreeItem && item.entry.type === 'directory'
        ? item.entry.path
        : deviceFsProvider.getCurrentRoot();

    const files = await vscode.window.showOpenDialog({
      canSelectMany: true,
      canSelectFiles: true,
      canSelectFolders: false,
      openLabel: vscode.l10n.t('Upload to {0}', targetDir),
    });
    if (!files || files.length === 0) {
      return;
    }

    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Uploading {0} file(s) to {1}...', files.length, targetDir),
        },
        async (progress) => {
          for (const fileUri of files) {
            const name = path.basename(fileUri.fsPath);
            const dest = joinRemotePath(targetDir, name);
            progress.report({ message: name });
            const data = new Uint8Array(await fs.readFile(fileUri.fsPath));
            await fsClient.writeFile(dest, data, {
              chunkSize: connectionManager.getSettings().transferChunkSize,
            });
          }
        },
      );
      deviceFsProvider.refresh(item instanceof DeviceFsTreeItem ? item : undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Upload failed: {0}', msg));
    }
  });

  register('openQuecPython.uploadFolderToDeviceDir', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const baseDir =
      item instanceof DeviceFsTreeItem && item.entry.type === 'directory'
        ? item.entry.path
        : deviceFsProvider.getCurrentRoot();

    const folders = await vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: false,
      canSelectFolders: true,
      openLabel: vscode.l10n.t('Upload Folder to {0}', baseDir),
    });
    if (!folders || folders.length === 0) {
      return;
    }

    const localFolder = folders[0].fsPath;
    const folderName = path.basename(localFolder);
    const remoteTarget = joinRemotePath(baseDir, folderName);
    const settings = connectionManager.getSettings();

    try {
      const plan = await planWorkspaceSync({
        localRoot: localFolder,
        remoteRoot: remoteTarget,
        ignorePatterns: settings.syncIgnorePatterns,
      });

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Uploading folder {0} -> {1}...', folderName, remoteTarget),
          cancellable: true,
        },
        async (progress, token) => {
          await fsClient.mkdir(remoteTarget, true);
          for (const entry of plan.items) {
            if (token.isCancellationRequested) {
              break;
            }
            if (entry.type === 'mkdir') {
              await fsClient.mkdir(entry.remotePath, true);
            } else if (entry.type === 'upload' && entry.localPath) {
              progress.report({ message: entry.relativePath });
              const data = new Uint8Array(await fs.readFile(entry.localPath));
              await fsClient.writeFile(entry.remotePath, data, {
                chunkSize: settings.transferChunkSize,
                createParents: false,
              });
            }
          }
        },
      );
      deviceFsProvider.refresh(item instanceof DeviceFsTreeItem ? item : undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Folder upload failed: {0}', msg));
    }
  });

  register('openQuecPython.downloadDeviceFile', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    let remotePath: string | undefined;
    if (item instanceof DeviceFsTreeItem) {
      remotePath = item.entry.path;
    } else {
      remotePath = await vscode.window.showInputBox({
        prompt: vscode.l10n.t('Remote file path to download'),
        value: `${deviceFsProvider.getCurrentRoot()}/main.py`,
      });
    }
    if (!remotePath) {
      return;
    }

    const defaultLocal = vscode.workspace.workspaceFolders?.[0]
      ? vscode.Uri.file(
          path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, basenameRemote(remotePath)),
        )
      : vscode.Uri.file(basenameRemote(remotePath));

    const saveUri = await vscode.window.showSaveDialog({
      defaultUri: defaultLocal,
      saveLabel: vscode.l10n.t('Download'),
    });
    if (!saveUri) {
      return;
    }

    try {
      const bytes = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Downloading {0}...', remotePath),
        },
        async (progress) => {
          let lastPct = 0;
          return fsClient.readFile(remotePath, {
            chunkSize: connectionManager.getSettings().transferChunkSize,
            onProgress: (p) => {
              if (p.percent !== undefined && p.percent > lastPct) {
                progress.report({ increment: p.percent - lastPct, message: `${p.percent}%` });
                lastPct = p.percent;
              }
            },
          });
        },
      );
      await fs.writeFile(saveUri.fsPath, bytes);
      void vscode.window.showInformationMessage(vscode.l10n.t('Saved to {0}', saveUri.fsPath));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Download failed: {0}', msg));
    }
  });

  register('openQuecPython.viewDeviceFile', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const remotePath =
      item instanceof DeviceFsTreeItem
        ? item.entry.path
        : await vscode.window.showInputBox({
            prompt: vscode.l10n.t('Remote file path to view'),
            value: `${deviceFsProvider.getCurrentRoot()}/main.py`,
          });
    if (!remotePath) {
      return;
    }

    try {
      const bytes = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: vscode.l10n.t('Reading {0}...', remotePath),
        },
        async () =>
          fsClient.readFile(remotePath, {
            chunkSize: connectionManager.getSettings().transferChunkSize,
          }),
      );

      if (isLikelyBinary(bytes)) {
        const downloadAction = vscode.l10n.t('Download...');
        const action = await vscode.window.showInformationMessage(
          vscode.l10n.t(
            '{0} appears to be a binary file ({1} bytes). Download it instead?',
            remotePath,
            bytes.byteLength,
          ),
          downloadAction,
        );
        if (action === downloadAction) {
          await vscode.commands.executeCommand('openQuecPython.downloadDeviceFile', item);
        }
        return;
      }

      const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const uri = previewProvider.setContent(remotePath, text);
      const doc = await vscode.workspace.openTextDocument(uri);
      await vscode.window.showTextDocument(doc, { preview: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(
        vscode.l10n.t('Failed to view {0}: {1}', remotePath, msg),
      );
    }
  });

  register('openQuecPython.runDeviceFile', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const client = connectionManager.getReplClient();
    if (!client) {
      return;
    }

    const remotePath =
      item instanceof DeviceFsTreeItem
        ? item.entry.path
        : await vscode.window.showInputBox({
            prompt: vscode.l10n.t('Remote Python file path to run'),
            value: '/usr/main.py',
          });
    if (!remotePath) {
      return;
    }

    await runScriptWithProgress(
      outputChannel,
      remotePath,
      vscode.l10n.t('Running {0} on device...', remotePath),
      (opts) => client.runFile(remotePath, opts),
    );
  });

  register('openQuecPython.createDeviceDir', async (item?: unknown) => {
    if (!(await ensureReplConnected(connectionManager))) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const parentDir =
      item instanceof DeviceFsTreeItem && item.entry.type === 'directory'
        ? item.entry.path
        : deviceFsProvider.getCurrentRoot();

    const folderName = await vscode.window.showInputBox({
      prompt: vscode.l10n.t('New folder name inside {0}', parentDir),
      placeHolder: vscode.l10n.t('e.g. lib'),
    });
    if (!folderName || folderName.trim().length === 0) {
      return;
    }

    try {
      const newDir = joinRemotePath(parentDir, folderName.trim());
      await fsClient.mkdir(newDir, true);
      deviceFsProvider.refresh(item instanceof DeviceFsTreeItem ? item : undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Failed to create folder: {0}', msg));
    }
  });

  register('openQuecPython.renameDeviceEntry', async (item?: unknown) => {
    if (!(item instanceof DeviceFsTreeItem)) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const newName = await vscode.window.showInputBox({
      prompt: vscode.l10n.t('Rename {0}', item.entry.path),
      value: item.entry.name,
    });
    if (!newName || newName.trim().length === 0 || newName.trim() === item.entry.name) {
      return;
    }

    const newPath = newName.trim().startsWith('/')
      ? normalizeRemotePath(newName.trim())
      : joinRemotePath(dirnameRemote(item.entry.path), newName.trim());

    try {
      await fsClient.rename(item.entry.path, newPath);
      deviceFsProvider.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Rename failed: {0}', msg));
    }
  });

  register('openQuecPython.deleteDeviceEntry', async (item?: unknown) => {
    if (!(item instanceof DeviceFsTreeItem)) {
      return;
    }
    const fsClient = connectionManager.getFsClient();
    if (!fsClient) {
      return;
    }

    const deleteAction = vscode.l10n.t('Delete');
    const confirm = await vscode.window.showWarningMessage(
      item.entry.type === 'directory'
        ? vscode.l10n.t('Delete folder (and all contents) "{0}" on device?', item.entry.path)
        : vscode.l10n.t('Delete file "{0}" on device?', item.entry.path),
      { modal: true },
      deleteAction,
    );
    if (confirm !== deleteAction) {
      return;
    }

    try {
      if (item.entry.type === 'directory') {
        await fsClient.removeDir(item.entry.path, true);
      } else {
        await fsClient.removeFile(item.entry.path);
      }
      deviceFsProvider.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Delete failed: {0}', msg));
    }
  });

  register('openQuecPython.initProject', async () => {
    await initProject(context);
  });

  register('openQuecPython.configureStubs', async () => {
    await configureStubs(context);
  });

  register('openQuecPython.quickMenu', async () => {
    interface MenuOption extends vscode.QuickPickItem {
      command: string;
    }
    const options: MenuOption[] = [];

    if (connectionManager.isReplConnected) {
      options.push(
        {
          label: `$(terminal) ${vscode.l10n.t('Open REPL Terminal')}`,
          description: connectionManager.getReplPortPath(),
          command: 'openQuecPython.openReplTerminal',
        },
        {
          label: `$(sync) ${vscode.l10n.t('Sync Workspace to /usr')}`,
          command: 'openQuecPython.syncWorkspace',
        },
        {
          label: `$(debug-disconnect) ${vscode.l10n.t('Disconnect REPL Port')}`,
          description: connectionManager.getReplPortPath(),
          command: 'openQuecPython.disconnectRepl',
        },
      );
    } else {
      options.push({
        label: `$(plug) ${vscode.l10n.t('Connect REPL Port...')}`,
        command: 'openQuecPython.connectRepl',
      });
    }

    if (connectionManager.isAtConnected) {
      options.push(
        {
          label: `$(radio-tower) ${vscode.l10n.t('Open AT Terminal')}`,
          description: connectionManager.getAtPortPath(),
          command: 'openQuecPython.openAtTerminal',
        },
        {
          label: `$(send) ${vscode.l10n.t('Send AT Command Preset...')}`,
          command: 'openQuecPython.sendAtPreset',
        },
        {
          label: `$(debug-disconnect) ${vscode.l10n.t('Disconnect AT Port')}`,
          description: connectionManager.getAtPortPath(),
          command: 'openQuecPython.disconnectAt',
        },
      );
    } else {
      options.push({
        label: `$(radio-tower) ${vscode.l10n.t('Connect AT Port...')}`,
        command: 'openQuecPython.connectAt',
      });
    }

    options.push(
      {
        label: `$(new-file) ${vscode.l10n.t('Init QuecPython Project')}`,
        command: 'openQuecPython.initProject',
      },
      {
        label: `$(sparkle) ${vscode.l10n.t('Configure IntelliSense Stubs')}`,
        command: 'openQuecPython.configureStubs',
      },
    );

    const picked = await vscode.window.showQuickPick(options, {
      placeHolder: vscode.l10n.t('Open QuecPython Quick Menu'),
    });
    if (picked) {
      await vscode.commands.executeCommand(picked.command);
    }
  });

  registerLanguageModelTools(context, {
    connectionManager,
    deviceFsProvider,
    outputChannel,
  });

  void refreshConfiguredStubs(context).catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    outputChannel.appendLine(`[stubs] Failed to refresh configured stubs path: ${msg}`);
  });

  const devicesVisibilitySub = devicesView.onDidChangeVisibility((e) => {
    if (e.visible) {
      void portMonitor.maybePromptAutoRefresh();
    }
  });
  if (devicesView.visible) {
    void portMonitor.maybePromptAutoRefresh();
  }
  void portMonitor.start();

  context.subscriptions.push(
    outputChannel,
    connectionManager,
    portMonitor,
    devicesProvider,
    deviceFsProvider,
    replTerminalManager,
    atTerminalManager,
    statusBar,
    previewProvider,
    devicesView,
    devicesVisibilitySub,
    deviceFsView,
    quickActionsView,
    vscode.workspace.registerTextDocumentContentProvider(DEVICE_PREVIEW_SCHEME, previewProvider),
  );
}

export function deactivate(): void {
  // All connections and terminals are disposed via context.subscriptions.
}

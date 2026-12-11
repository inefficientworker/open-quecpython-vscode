import * as vscode from 'vscode';
import { DeviceFileEntry } from '../../core/types.js';
import { ConnectionManager } from '../connectionManager.js';

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class DeviceFsTreeItem extends vscode.TreeItem {
  public readonly entry: DeviceFileEntry;

  constructor(entry: DeviceFileEntry) {
    const isDir = entry.type === 'directory';
    super(
      entry.name,
      isDir ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
    );

    this.entry = entry;
    this.tooltip = `${entry.path}${isDir ? ' (Directory)' : ` (${formatByteSize(entry.size)})`}`;

    if (isDir) {
      this.contextValue = 'fsDir';
      this.iconPath = vscode.ThemeIcon.Folder;
    } else if (entry.name.toLowerCase().endsWith('.py')) {
      this.contextValue = 'fsPyFile';
      this.description = formatByteSize(entry.size);
      this.iconPath = new vscode.ThemeIcon('file-code');
      this.command = {
        command: 'openQuecPython.viewDeviceFile',
        title: 'View File',
        arguments: [this],
      };
    } else {
      this.contextValue = 'fsFile';
      this.description = formatByteSize(entry.size);
      this.iconPath = vscode.ThemeIcon.File;
      this.command = {
        command: 'openQuecPython.viewDeviceFile',
        title: 'View File',
        arguments: [this],
      };
    }
  }
}

export class DeviceFsTreeProvider
  implements vscode.TreeDataProvider<DeviceFsTreeItem>, vscode.Disposable
{
  private readonly connectionManager: ConnectionManager;
  private readonly changeEmitter = new vscode.EventEmitter<DeviceFsTreeItem | undefined | void>();
  public readonly onDidChangeTreeData = this.changeEmitter.event;
  private readonly subscription: vscode.Disposable;
  private currentRoot: string;

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
    this.currentRoot = connectionManager.getSettings().defaultRemoteRoot;
    this.subscription = this.connectionManager.onDidChangeConnection(() => {
      this.refresh();
    });
  }

  public getCurrentRoot(): string {
    return this.currentRoot;
  }

  public toggleRoot(): string {
    this.currentRoot = this.currentRoot === '/usr' ? '/' : '/usr';
    this.refresh();
    return this.currentRoot;
  }

  public refresh(element?: DeviceFsTreeItem): void {
    this.changeEmitter.fire(element);
  }

  public getTreeItem(element: DeviceFsTreeItem): vscode.TreeItem {
    return element;
  }

  public async getChildren(element?: DeviceFsTreeItem): Promise<DeviceFsTreeItem[]> {
    const fsClient = this.connectionManager.getFsClient();
    if (!fsClient || !this.connectionManager.isReplConnected) {
      return [];
    }

    const targetDir = element ? element.entry.path : this.currentRoot;
    try {
      const entries = await fsClient.listDir(targetDir);
      return entries.map((entry) => new DeviceFsTreeItem(entry));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`Failed to list ${targetDir}: ${msg}`);
      return [];
    }
  }

  public dispose(): void {
    this.subscription.dispose();
    this.changeEmitter.dispose();
  }
}

import * as vscode from 'vscode';
import { DeviceFsClient } from '../../core/deviceFsClient.js';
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
    this.tooltip = isDir
      ? vscode.l10n.t('{0} (Directory)', entry.path)
      : `${entry.path} (${formatByteSize(entry.size)})`;

    if (isDir) {
      this.contextValue = 'fsDir';
      this.iconPath = vscode.ThemeIcon.Folder;
    } else if (entry.name.toLowerCase().endsWith('.py')) {
      this.contextValue = 'fsPyFile';
      this.description = formatByteSize(entry.size);
      this.iconPath = new vscode.ThemeIcon('file-code');
      this.command = {
        command: 'openQuecPython.viewDeviceFile',
        title: vscode.l10n.t('View File'),
        arguments: [this],
      };
    } else {
      this.contextValue = 'fsFile';
      this.description = formatByteSize(entry.size);
      this.iconPath = vscode.ThemeIcon.File;
      this.command = {
        command: 'openQuecPython.viewDeviceFile',
        title: vscode.l10n.t('View File'),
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
  private activeFsClient: DeviceFsClient | undefined;
  private readonly inFlightLists = new Map<string, Promise<DeviceFsTreeItem[]>>();

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
    this.currentRoot = connectionManager.getSettings().defaultRemoteRoot;
    this.subscription = this.connectionManager.onDidChangeConnection(() => {
      if (this.connectionManager.getFsClient() !== this.activeFsClient) {
        this.inFlightLists.clear();
        this.activeFsClient = this.connectionManager.getFsClient();
      }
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
      this.inFlightLists.clear();
      this.activeFsClient = undefined;
      return [];
    }

    if (this.activeFsClient !== fsClient) {
      this.inFlightLists.clear();
      this.activeFsClient = fsClient;
    }

    const targetDir = element ? element.entry.path : this.currentRoot;
    const existing = this.inFlightLists.get(targetDir);
    if (existing) {
      return existing;
    }

    const listPromise = fsClient
      .listDir(targetDir)
      .then((entries) => entries.map((entry) => new DeviceFsTreeItem(entry)))
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        void vscode.window.showErrorMessage(
          vscode.l10n.t('Failed to list {0}: {1}', targetDir, msg),
        );
        return [];
      })
      .finally(() => {
        if (this.inFlightLists.get(targetDir) === listPromise) {
          this.inFlightLists.delete(targetDir);
        }
      });

    this.inFlightLists.set(targetDir, listPromise);
    return listPromise;
  }

  public dispose(): void {
    this.inFlightLists.clear();
    this.activeFsClient = undefined;
    this.subscription.dispose();
    this.changeEmitter.dispose();
  }
}

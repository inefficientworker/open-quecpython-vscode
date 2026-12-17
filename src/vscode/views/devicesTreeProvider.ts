import * as vscode from 'vscode';
import { classifyAndSortPorts } from '../../core/quectelUsb.js';
import { ClassifiedSerialPort } from '../../core/types.js';
import { ConnectionManager } from '../connectionManager.js';
import { PortMonitor } from '../portMonitor.js';

export class DevicePortTreeItem extends vscode.TreeItem {
  public readonly classified: ClassifiedSerialPort;

  constructor(
    classified: ClassifiedSerialPort,
    isReplConnected: boolean,
    isAtConnected: boolean,
  ) {
    const port = classified.info;
    const label = classified.moduleName
      ? `${port.path} — ${classified.moduleName}`
      : port.path;
    super(label, vscode.TreeItemCollapsibleState.None);

    this.classified = classified;

    const descParts: string[] = [classified.roleLabel];
    if (classified.interfaceNumber) {
      descParts.push(`if${classified.interfaceNumber}`);
    }
    if (isReplConnected) {
      descParts.push('• REPL Connected');
    } else if (isAtConnected) {
      descParts.push('• AT Connected');
    }
    this.description = descParts.join(' ');

    if (isReplConnected) {
      this.contextValue = 'portConnectedRepl';
      this.iconPath = new vscode.ThemeIcon('plug', new vscode.ThemeColor('charts.green'));
    } else if (isAtConnected) {
      this.contextValue = 'portConnectedAt';
      this.iconPath = new vscode.ThemeIcon('radio-tower', new vscode.ThemeColor('charts.blue'));
    } else if (classified.isQuectel) {
      this.contextValue = 'port';
      this.iconPath = new vscode.ThemeIcon('circuit-board');
    } else if (classified.isKnownUsbUart) {
      this.contextValue = 'port';
      this.iconPath = new vscode.ThemeIcon('vm-connect');
    } else {
      this.contextValue = 'port';
      this.iconPath = new vscode.ThemeIcon('debug-disconnect');
    }

    const tooltipLines = [
      `Port: ${port.path}`,
      `Role Hint: ${classified.roleLabel} (${classified.roleConfidence} confidence)`,
    ];
    if (classified.vendorName) {
      tooltipLines.push(`Vendor: ${classified.vendorName}`);
    }
    if (classified.moduleName) {
      tooltipLines.push(`Module: ${classified.moduleName}`);
    }
    if (port.vendorId || port.productId) {
      tooltipLines.push(`USB ID: ${port.vendorId ?? '????'}:${port.productId ?? '????'}`);
    }
    if (port.serialNumber) {
      tooltipLines.push(`Serial Number: ${port.serialNumber}`);
    }
    if (port.pnpId) {
      tooltipLines.push(`PnP ID: ${port.pnpId}`);
    }
    if (port.locationId) {
      tooltipLines.push(`Location: ${port.locationId}`);
    }
    if (isReplConnected) {
      tooltipLines.push('Status: Connected as REPL');
    } else if (isAtConnected) {
      tooltipLines.push('Status: Connected as AT');
    }
    this.tooltip = tooltipLines.join('\n');
  }
}

class EmptyPortsTreeItem extends vscode.TreeItem {
  constructor(message: string) {
    super(message, vscode.TreeItemCollapsibleState.None);
    this.iconPath = new vscode.ThemeIcon('info');
    this.command = {
      command: 'openQuecPython.refreshPorts',
      title: 'Refresh Serial Ports',
    };
  }
}

export class DevicesTreeProvider
  implements vscode.TreeDataProvider<vscode.TreeItem>, vscode.Disposable
{
  private readonly connectionManager: ConnectionManager;
  private readonly portMonitor: PortMonitor;
  private readonly changeEmitter = new vscode.EventEmitter<vscode.TreeItem | undefined | void>();
  public readonly onDidChangeTreeData = this.changeEmitter.event;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(connectionManager: ConnectionManager, portMonitor: PortMonitor) {
    this.connectionManager = connectionManager;
    this.portMonitor = portMonitor;
    this.disposables.push(
      this.connectionManager.onDidChangeConnection(() => {
        this.refresh();
      }),
      this.portMonitor.onDidChangePorts(() => {
        this.refresh();
      }),
    );
  }

  public refresh(): void {
    this.changeEmitter.fire();
  }

  public getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  public async getChildren(element?: vscode.TreeItem): Promise<vscode.TreeItem[]> {
    if (element) {
      return [];
    }

    const rawPorts =
      this.portMonitor.getCachedPorts() ?? (await this.portMonitor.refreshPorts());
    const lastError = this.portMonitor.getLastError();
    if (lastError) {
      return [new EmptyPortsTreeItem(`Failed to enumerate ports: ${lastError}`)];
    }
    if (rawPorts.length === 0) {
      return [new EmptyPortsTreeItem('No serial ports found (click to refresh)')];
    }

    const sorted = classifyAndSortPorts(rawPorts);
    const activeRepl = this.connectionManager.isReplConnected
      ? this.connectionManager.getReplPortPath()
      : undefined;
    const activeAt = this.connectionManager.isAtConnected
      ? this.connectionManager.getAtPortPath()
      : undefined;

    return sorted.map(
      (port) =>
        new DevicePortTreeItem(
          port,
          activeRepl === port.info.path,
          activeAt === port.info.path,
        ),
    );
  }

  public dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.changeEmitter.dispose();
  }
}

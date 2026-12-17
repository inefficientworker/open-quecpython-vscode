import * as vscode from 'vscode';
import { classifyAndSortPorts } from '../../core/quectelUsb.js';
import { ClassifiedSerialPort } from '../../core/types.js';
import { ConnectionManager } from '../connectionManager.js';
import { PortMonitor } from '../portMonitor.js';

function localizeRoleLabel(roleLabel: string): string {
  switch (roleLabel) {
    case 'Quectel Serial':
      return vscode.l10n.t('Quectel Serial');
    case 'Serial':
      return vscode.l10n.t('Serial');
    default:
      return roleLabel;
  }
}

function localizeRoleConfidence(confidence: ClassifiedSerialPort['roleConfidence']): string {
  switch (confidence) {
    case 'high':
      return vscode.l10n.t('high');
    case 'medium':
      return vscode.l10n.t('medium');
    case 'low':
      return vscode.l10n.t('low');
  }
}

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

    const displayRoleLabel = localizeRoleLabel(classified.roleLabel);
    const descParts: string[] = [displayRoleLabel];
    if (classified.interfaceNumber) {
      descParts.push(`if${classified.interfaceNumber}`);
    }
    if (isReplConnected) {
      descParts.push(`• ${vscode.l10n.t('REPL Connected')}`);
    } else if (isAtConnected) {
      descParts.push(`• ${vscode.l10n.t('AT Connected')}`);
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
      vscode.l10n.t('Port: {0}', port.path),
      vscode.l10n.t(
        'Role Hint: {0} ({1} confidence)',
        displayRoleLabel,
        localizeRoleConfidence(classified.roleConfidence),
      ),
    ];
    if (classified.vendorName) {
      tooltipLines.push(vscode.l10n.t('Vendor: {0}', classified.vendorName));
    }
    if (classified.moduleName) {
      tooltipLines.push(vscode.l10n.t('Module: {0}', classified.moduleName));
    }
    if (port.vendorId || port.productId) {
      tooltipLines.push(
        vscode.l10n.t('USB ID: {0}:{1}', port.vendorId ?? '????', port.productId ?? '????'),
      );
    }
    if (port.serialNumber) {
      tooltipLines.push(vscode.l10n.t('Serial Number: {0}', port.serialNumber));
    }
    if (port.pnpId) {
      tooltipLines.push(vscode.l10n.t('PnP ID: {0}', port.pnpId));
    }
    if (port.locationId) {
      tooltipLines.push(vscode.l10n.t('Location: {0}', port.locationId));
    }
    if (isReplConnected) {
      tooltipLines.push(vscode.l10n.t('Status: Connected as REPL'));
    } else if (isAtConnected) {
      tooltipLines.push(vscode.l10n.t('Status: Connected as AT'));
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
      title: vscode.l10n.t('Refresh Serial Ports'),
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
      return [
        new EmptyPortsTreeItem(vscode.l10n.t('Failed to enumerate ports: {0}', lastError)),
      ];
    }
    if (rawPorts.length === 0) {
      return [
        new EmptyPortsTreeItem(vscode.l10n.t('No serial ports found (click to refresh)')),
      ];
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

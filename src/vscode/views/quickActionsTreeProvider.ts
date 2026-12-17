import * as vscode from 'vscode';

interface QuickActionSpec {
  label: string;
  description: string;
  command: string;
  icon: string;
}

function getQuickActions(): QuickActionSpec[] {
  return [
    {
      label: vscode.l10n.t('Open REPL Terminal'),
      description: vscode.l10n.t('Interactive QuecPython shell'),
      command: 'openQuecPython.openReplTerminal',
      icon: 'terminal',
    },
    {
      label: vscode.l10n.t('Open AT Terminal'),
      description: vscode.l10n.t('Interactive AT command console'),
      command: 'openQuecPython.openAtTerminal',
      icon: 'radio-tower',
    },
    {
      label: vscode.l10n.t('Send AT Command Preset'),
      description: vscode.l10n.t('AT, ATI, CSQ, CEREG, etc.'),
      command: 'openQuecPython.sendAtPreset',
      icon: 'send',
    },
    {
      label: vscode.l10n.t('Run Active File on Device'),
      description: vscode.l10n.t('Execute current .py editor'),
      command: 'openQuecPython.runActiveFile',
      icon: 'play',
    },
    {
      label: vscode.l10n.t('Upload Active File to Device'),
      description: vscode.l10n.t('Copy current file to /usr'),
      command: 'openQuecPython.uploadActiveFile',
      icon: 'cloud-upload',
    },
    {
      label: vscode.l10n.t('Sync Workspace to /usr'),
      description: vscode.l10n.t('Upload project respecting ignore rules'),
      command: 'openQuecPython.syncWorkspace',
      icon: 'sync',
    },
    {
      label: vscode.l10n.t('Init QuecPython Project'),
      description: vscode.l10n.t('Create main.py & configure stubs'),
      command: 'openQuecPython.initProject',
      icon: 'new-file',
    },
    {
      label: vscode.l10n.t('Configure IntelliSense Stubs'),
      description: vscode.l10n.t('Enable Pylance QuecPython autocomplete'),
      command: 'openQuecPython.configureStubs',
      icon: 'sparkle',
    },
  ];
}

class QuickActionTreeItem extends vscode.TreeItem {
  constructor(spec: QuickActionSpec) {
    super(spec.label, vscode.TreeItemCollapsibleState.None);
    this.description = spec.description;
    this.iconPath = new vscode.ThemeIcon(spec.icon);
    this.command = {
      command: spec.command,
      title: spec.label,
    };
  }
}

export class QuickActionsTreeProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  public getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  public getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
    if (element) {
      return [];
    }
    return getQuickActions().map((action) => new QuickActionTreeItem(action));
  }
}

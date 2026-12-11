import * as vscode from 'vscode';

interface QuickActionSpec {
  label: string;
  description: string;
  command: string;
  icon: string;
}

const QUICK_ACTIONS: QuickActionSpec[] = [
  {
    label: 'Open REPL Terminal',
    description: 'Interactive QuecPython shell',
    command: 'openQuecPython.openReplTerminal',
    icon: 'terminal',
  },
  {
    label: 'Open AT Terminal',
    description: 'Interactive AT command console',
    command: 'openQuecPython.openAtTerminal',
    icon: 'radio-tower',
  },
  {
    label: 'Send AT Command Preset',
    description: 'AT, ATI, CSQ, CEREG, etc.',
    command: 'openQuecPython.sendAtPreset',
    icon: 'send',
  },
  {
    label: 'Run Active File on Device',
    description: 'Execute current .py editor',
    command: 'openQuecPython.runActiveFile',
    icon: 'play',
  },
  {
    label: 'Upload Active File to Device',
    description: 'Copy current file to /usr',
    command: 'openQuecPython.uploadActiveFile',
    icon: 'cloud-upload',
  },
  {
    label: 'Sync Workspace to /usr',
    description: 'Upload project respecting ignore rules',
    command: 'openQuecPython.syncWorkspace',
    icon: 'sync',
  },
  {
    label: 'Init QuecPython Project',
    description: 'Create main.py & configure stubs',
    command: 'openQuecPython.initProject',
    icon: 'new-file',
  },
  {
    label: 'Configure IntelliSense Stubs',
    description: 'Enable Pylance QuecPython autocomplete',
    command: 'openQuecPython.configureStubs',
    icon: 'sparkle',
  },
];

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
    return QUICK_ACTIONS.map((action) => new QuickActionTreeItem(action));
  }
}

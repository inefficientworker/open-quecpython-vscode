import * as vscode from 'vscode';
import { ConnectionManager } from './connectionManager.js';

export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private readonly connectionManager: ConnectionManager;
  private readonly subscription: vscode.Disposable;

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.command = 'openQuecPython.quickMenu';
    this.subscription = this.connectionManager.onDidChangeConnection(() => {
      this.update();
    });
    this.update();
    this.item.show();
  }

  public update(): void {
    const replConnected = this.connectionManager.isReplConnected;
    const atConnected = this.connectionManager.isAtConnected;
    const replPort = this.connectionManager.getReplPortPath();
    const replBaud = this.connectionManager.getReplBaudRate();
    const atPort = this.connectionManager.getAtPortPath();
    const atBaud = this.connectionManager.getAtBaudRate();

    if (!replConnected && !atConnected) {
      this.item.text = '$(plug) QuecPython: Disconnected';
      this.item.tooltip = 'Click to connect a QuecPython REPL or AT serial port';
      return;
    }

    if (replConnected && atConnected) {
      this.item.text = `$(circuit-board) QPY: ${replPort} | AT: ${atPort}`;
      this.item.tooltip =
        `REPL: ${replPort} (${replBaud} baud)\n` +
        `AT: ${atPort} (${atBaud} baud)\nClick for QuecPython Quick Menu`;
      return;
    }

    if (replConnected) {
      const mode = this.connectionManager.getReplClient()?.getActiveMode();
      const modeText = mode ? ` [${mode}]` : '';
      this.item.text = `$(circuit-board) QPY REPL: ${replPort} (${replBaud})${modeText}`;
      this.item.tooltip = `Connected to QuecPython REPL on ${replPort} @ ${replBaud} baud\nClick for QuecPython Quick Menu`;
      return;
    }

    this.item.text = `$(radio-tower) QPY AT: ${atPort} (${atBaud})`;
    this.item.tooltip = `Connected to QuecPython AT on ${atPort} @ ${atBaud} baud\nClick for QuecPython Quick Menu`;
  }

  public dispose(): void {
    this.subscription.dispose();
    this.item.dispose();
  }
}

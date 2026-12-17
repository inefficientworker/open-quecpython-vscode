import * as vscode from 'vscode';
import { SerialSession } from '../../core/serialSession.js';
import { ConnectionManager } from '../connectionManager.js';

const MAX_HISTORY = 100;

class AtPseudoterminal implements vscode.Pseudoterminal {
  private readonly writeEmitter = new vscode.EventEmitter<string>();
  private readonly closeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidWrite = this.writeEmitter.event;
  public readonly onDidClose = this.closeEmitter.event;

  private readonly connectionManager: ConnectionManager;
  private readonly decoder = new TextDecoder('utf-8', { fatal: false });
  private attachedSession: SerialSession | undefined;
  private unsubData: (() => void) | undefined;
  private connSub: vscode.Disposable | undefined;

  private lineBuffer = '';
  private readonly history: string[] = [];
  private historyIndex = -1;

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
  }

  public open(): void {
    this.connSub = this.connectionManager.onDidChangeConnection(() => {
      this.syncSessionAttachment(true);
    });
    this.syncSessionAttachment(false);
  }

  public close(): void {
    this.detachSession();
    this.connSub?.dispose();
    this.connSub = undefined;
    this.writeEmitter.dispose();
    this.closeEmitter.dispose();
  }

  public handleInput(data: string): void {
    if (data === '\x1b[A') {
      this.navigateHistory(-1);
      return;
    }
    if (data === '\x1b[B') {
      this.navigateHistory(1);
      return;
    }
    if (data.startsWith('\x1b')) {
      // Ignore unsupported ANSI control sequences in AT line editor
      return;
    }

    for (let i = 0; i < data.length; i += 1) {
      const ch = data[i];

      if (ch === '\x03') {
        this.lineBuffer = '';
        this.historyIndex = -1;
        this.writeEmitter.fire('^C\r\n');
        continue;
      }

      if (ch === '\x7f' || ch === '\b') {
        if (this.lineBuffer.length > 0) {
          this.lineBuffer = this.lineBuffer.slice(0, -1);
          this.writeEmitter.fire('\b \b');
        }
        continue;
      }

      if (ch === '\r' || ch === '\n') {
        if (ch === '\n' && i > 0 && data[i - 1] === '\r') {
          continue;
        }
        const cmd = this.lineBuffer;
        this.lineBuffer = '';
        this.historyIndex = -1;
        this.writeEmitter.fire('\r\n');
        this.transmitCommand(cmd);
        continue;
      }

      if (ch.charCodeAt(0) >= 0x20) {
        this.lineBuffer += ch;
        this.writeEmitter.fire(ch);
      }
    }
  }

  public sendPresetCommand(command: string): void {
    this.clearCurrentLineDisplay();
    this.lineBuffer = '';
    this.historyIndex = -1;
    this.writeEmitter.fire(`${command}\r\n`);
    this.transmitCommand(command);
  }

  private transmitCommand(command: string): void {
    const trimmed = command.trim();
    if (trimmed.length > 0) {
      if (this.history[this.history.length - 1] !== trimmed) {
        this.history.push(trimmed);
        if (this.history.length > MAX_HISTORY) {
          this.history.shift();
        }
      }
    }

    const session = this.connectionManager.getAtSession();
    if (!session || !session.isOpen) {
      this.writeEmitter.fire(
        `\x1b[33m${vscode.l10n.t('[AT port is disconnected. Connect an AT port in the QuecPython sidebar.]')}\x1b[0m\r\n`,
      );
      return;
    }

    void session.writeInteractive(trimmed + '\r\n').catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.writeEmitter.fire(`\r\n${vscode.l10n.t('[AT write error: {0}]', msg)}\r\n`);
    });
  }

  private navigateHistory(delta: -1 | 1): void {
    if (this.history.length === 0) {
      return;
    }

    if (delta === -1) {
      if (this.historyIndex === -1) {
        this.historyIndex = this.history.length - 1;
      } else if (this.historyIndex > 0) {
        this.historyIndex -= 1;
      }
    } else {
      if (this.historyIndex === -1) {
        return;
      }
      if (this.historyIndex < this.history.length - 1) {
        this.historyIndex += 1;
      } else {
        this.historyIndex = -1;
      }
    }

    const nextText = this.historyIndex === -1 ? '' : this.history[this.historyIndex];
    this.replaceCurrentLineDisplay(nextText);
  }

  private clearCurrentLineDisplay(): void {
    if (this.lineBuffer.length === 0) {
      return;
    }
    const erase = '\b \b'.repeat(this.lineBuffer.length);
    this.writeEmitter.fire(erase);
  }

  private replaceCurrentLineDisplay(newText: string): void {
    this.clearCurrentLineDisplay();
    this.lineBuffer = newText;
    if (newText.length > 0) {
      this.writeEmitter.fire(newText);
    }
  }

  private syncSessionAttachment(isReconnectEvent: boolean): void {
    const current = this.connectionManager.getAtSession();
    if (current === this.attachedSession) {
      return;
    }

    const hadSession = Boolean(this.attachedSession);
    this.detachSession();

    if (!current || !current.isOpen) {
      if (hadSession || !isReconnectEvent) {
        this.writeEmitter.fire(
          `\r\n\x1b[33m${vscode.l10n.t('[QuecPython AT port disconnected]')}\x1b[0m\r\n`,
        );
      }
      return;
    }

    this.attachedSession = current;
    const port = this.connectionManager.getAtPortPath() ?? current.path;
    const baud = this.connectionManager.getAtBaudRate() ?? 115200;

    this.writeEmitter.fire(
      `\x1b[36m${vscode.l10n.t('[Open QuecPython AT Terminal connected: {0} @ {1} baud]', port, baud)}\x1b[0m\r\n` +
        `\x1b[90m${vscode.l10n.t('Type an AT command and press Enter (Up/Down for history).')}\x1b[0m\r\n`,
    );

    this.unsubData = current.onInteractiveData((chunk) => {
      const text = this.decoder.decode(chunk, { stream: true });
      if (text.length > 0) {
        this.writeEmitter.fire(text);
      }
    });
  }

  private detachSession(): void {
    this.unsubData?.();
    this.unsubData = undefined;
    this.attachedSession = undefined;
  }
}

export class AtTerminalManager implements vscode.Disposable {
  private readonly connectionManager: ConnectionManager;
  private terminal: vscode.Terminal | undefined;
  private pty: AtPseudoterminal | undefined;
  private readonly closeListener: vscode.Disposable;

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
    this.closeListener = vscode.window.onDidCloseTerminal((closed) => {
      if (closed === this.terminal) {
        this.terminal = undefined;
        this.pty = undefined;
      }
    });
  }

  public openOrShow(preserveFocus = false): void {
    if (this.terminal) {
      this.terminal.show(preserveFocus);
      return;
    }

    const pty = new AtPseudoterminal(this.connectionManager);
    const terminal = vscode.window.createTerminal({
      name: 'QuecPython AT',
      pty,
    });
    this.pty = pty;
    this.terminal = terminal;
    terminal.show(preserveFocus);
  }

  public sendPresetCommand(command: string): void {
    this.openOrShow(false);
    // Defer slightly on initial open so Pseudoterminal.open() finishes attaching
    setTimeout(() => {
      this.pty?.sendPresetCommand(command);
    }, 50);
  }

  public dispose(): void {
    this.closeListener.dispose();
    this.terminal?.dispose();
    this.terminal = undefined;
    this.pty = undefined;
  }
}

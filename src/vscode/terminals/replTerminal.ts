import * as vscode from 'vscode';
import { SerialSession } from '../../core/serialSession.js';
import { ConnectionManager } from '../connectionManager.js';

class ReplPseudoterminal implements vscode.Pseudoterminal {
  private readonly writeEmitter = new vscode.EventEmitter<string>();
  private readonly closeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidWrite = this.writeEmitter.event;
  public readonly onDidClose = this.closeEmitter.event;

  private readonly connectionManager: ConnectionManager;
  private readonly decoder = new TextDecoder('utf-8', { fatal: false });
  private attachedSession: SerialSession | undefined;
  private unsubData: (() => void) | undefined;
  private connSub: vscode.Disposable | undefined;
  private isOpened = false;

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
  }

  public open(): void {
    this.isOpened = true;
    this.connSub = this.connectionManager.onDidChangeConnection(() => {
      this.syncSessionAttachment(true);
    });
    this.syncSessionAttachment(false);
  }

  public close(): void {
    this.isOpened = false;
    this.detachSession();
    this.connSub?.dispose();
    this.connSub = undefined;
    this.writeEmitter.dispose();
    this.closeEmitter.dispose();
  }

  public handleInput(data: string): void {
    const session = this.connectionManager.getReplSession();
    if (!session || !session.isOpen) {
      if (data === '\r' || data === '\n') {
        this.writeEmitter.fire('\r\n[QuecPython REPL is disconnected. Connect a REPL port in the QuecPython sidebar.]\r\n');
      }
      return;
    }

    void session.writeInteractive(data).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.writeEmitter.fire(`\r\n[Write error: ${msg}]\r\n`);
    });
  }

  public writeNotice(text: string): void {
    if (this.isOpened) {
      this.writeEmitter.fire(text);
    }
  }

  private syncSessionAttachment(isReconnectEvent: boolean): void {
    const current = this.connectionManager.getReplSession();
    if (current === this.attachedSession) {
      return;
    }

    const hadSession = Boolean(this.attachedSession);
    this.detachSession();

    if (!current || !current.isOpen) {
      if (hadSession || !isReconnectEvent) {
        this.writeEmitter.fire(
          '\r\n\x1b[33m[QuecPython REPL disconnected]\x1b[0m\r\n',
        );
      }
      return;
    }

    this.attachedSession = current;
    const port = this.connectionManager.getReplPortPath() ?? current.path;
    const baud = this.connectionManager.getReplBaudRate() ?? 115200;

    this.writeEmitter.fire(
      `\x1b[36m[Open QuecPython REPL connected: ${port} @ ${baud} baud]\x1b[0m\r\n` +
        `\x1b[90mTips: Ctrl-C interrupt | Ctrl-D soft reset\x1b[0m\r\n`,
    );

    this.unsubData = current.onInteractiveData((chunk) => {
      const text = this.decoder.decode(chunk, { stream: true });
      if (text.length > 0) {
        this.writeEmitter.fire(text);
      }
    });

    if (!isReconnectEvent) {
      // Gently poke prompt when attaching to an already-open REPL session
      void current.writeInteractive('\r').catch(() => undefined);
    }
  }

  private detachSession(): void {
    this.unsubData?.();
    this.unsubData = undefined;
    this.attachedSession = undefined;
  }
}

export class ReplTerminalManager implements vscode.Disposable {
  private readonly connectionManager: ConnectionManager;
  private terminal: vscode.Terminal | undefined;
  private pty: ReplPseudoterminal | undefined;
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

    const pty = new ReplPseudoterminal(this.connectionManager);
    const terminal = vscode.window.createTerminal({
      name: 'QuecPython REPL',
      pty,
    });
    this.pty = pty;
    this.terminal = terminal;
    terminal.show(preserveFocus);
  }

  public dispose(): void {
    this.closeListener.dispose();
    this.terminal?.dispose();
    this.terminal = undefined;
    this.pty = undefined;
  }
}

import * as vscode from 'vscode';
import { SerialSession } from '../../core/serialSession.js';
import { ConnectionManager } from '../connectionManager.js';

const INITIAL_PROMPT_POKE_DELAY_MS = 50;
const POST_EXCLUSIVE_PROMPT_POKE_DELAY_MS = 30;

export class ReplPseudoterminal implements vscode.Pseudoterminal {
  private readonly writeEmitter = new vscode.EventEmitter<string>();
  private readonly closeEmitter = new vscode.EventEmitter<void>();
  public readonly onDidWrite = this.writeEmitter.event;
  public readonly onDidClose = this.closeEmitter.event;

  private readonly connectionManager: ConnectionManager;
  private readonly decoder = new TextDecoder('utf-8', { fatal: false });
  private attachedSession: SerialSession | undefined;
  private unsubData: (() => void) | undefined;
  private unsubExclusiveEnd: (() => void) | undefined;
  private promptPokeTimer: ReturnType<typeof setTimeout> | undefined;
  private needsInitialPrompt = false;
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
        this.writeEmitter.fire(
          `\r\n${vscode.l10n.t('[QuecPython REPL is disconnected. Connect a REPL port in the QuecPython sidebar.]')}\r\n`,
        );
      }
      return;
    }

    this.needsInitialPrompt = false;
    this.clearPromptPokeTimer();

    void session.writeInteractive(data).catch((err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.writeEmitter.fire(`\r\n${vscode.l10n.t('[Write error: {0}]', msg)}\r\n`);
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
          `\r\n\x1b[33m${vscode.l10n.t('[QuecPython REPL disconnected]')}\x1b[0m\r\n`,
        );
      }
      return;
    }

    this.attachedSession = current;
    this.needsInitialPrompt = true;
    const port = this.connectionManager.getReplPortPath() ?? current.path;
    const baud = this.connectionManager.getReplBaudRate() ?? 115200;

    this.writeEmitter.fire(
      `\x1b[36m${vscode.l10n.t('[Open QuecPython REPL connected: {0} @ {1} baud]', port, baud)}\x1b[0m\r\n` +
        `\x1b[90m${vscode.l10n.t('Tips: Ctrl-C interrupt | Ctrl-D soft reset')}\x1b[0m\r\n`,
    );

    this.unsubData = current.onInteractiveData((chunk) => {
      const text = this.decoder.decode(chunk, { stream: true });
      if (text.length > 0) {
        this.needsInitialPrompt = false;
        this.clearPromptPokeTimer();
        this.writeEmitter.fire(text);
      }
    });

    this.unsubExclusiveEnd = current.onExclusiveEnd(() => {
      if (this.needsInitialPrompt && this.attachedSession === current && current.isOpen) {
        this.schedulePromptPoke(current, POST_EXCLUSIVE_PROMPT_POKE_DELAY_MS);
      }
    });

    this.schedulePromptPoke(current, INITIAL_PROMPT_POKE_DELAY_MS);
  }

  private schedulePromptPoke(session: SerialSession, delayMs: number): void {
    this.clearPromptPokeTimer();
    if (!this.needsInitialPrompt || this.attachedSession !== session || !session.isOpen) {
      return;
    }

    this.promptPokeTimer = setTimeout(() => {
      this.promptPokeTimer = undefined;
      if (
        !this.needsInitialPrompt ||
        this.attachedSession !== session ||
        !session.isOpen ||
        session.isExclusive
      ) {
        return;
      }
      void session.writeInteractive('\r').catch(() => undefined);
    }, delayMs);
  }

  private clearPromptPokeTimer(): void {
    if (this.promptPokeTimer !== undefined) {
      clearTimeout(this.promptPokeTimer);
      this.promptPokeTimer = undefined;
    }
  }

  private detachSession(): void {
    this.clearPromptPokeTimer();
    this.needsInitialPrompt = false;
    this.unsubData?.();
    this.unsubData = undefined;
    this.unsubExclusiveEnd?.();
    this.unsubExclusiveEnd = undefined;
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

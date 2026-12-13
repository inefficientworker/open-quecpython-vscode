import { AsyncMutex } from './mutex.js';
import { SerialTransport } from './types.js';

const MAX_BUFFER_CHARS = 512 * 1024;
const CTRL_C_BYTE = 0x03;

function containsInterruptByte(data: string | Uint8Array): boolean {
  if (typeof data === 'string') {
    return data.includes('\x03');
  }
  for (let i = 0; i < data.byteLength; i += 1) {
    if (data[i] === CTRL_C_BYTE) {
      return true;
    }
  }
  return false;
}

/**
 * Wraps a SerialTransport with exclusive protocol locking and an accumulation
 * buffer. Interactive terminal listeners receive live bytes except while an
 * exclusive protocol operation (e.g. REPL exec or FS transfer) is active.
 */
export class SerialSession {
  public readonly transport: SerialTransport;
  private readonly mutex = new AsyncMutex();
  private readonly decoder = new TextDecoder('utf-8', { fatal: false });
  private readonly interactiveListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly exclusiveEndListeners = new Set<() => void>();
  private readonly errorListeners = new Set<(err: Error) => void>();
  private readonly closeListeners = new Set<() => void>();
  private readonly bufferWaiters = new Set<() => void>();

  private exclusiveDepth = 0;
  private buffer = '';
  private unsubData?: () => void;
  private unsubError?: () => void;
  private unsubClose?: () => void;

  constructor(transport: SerialTransport) {
    this.transport = transport;
    this.attachTransportListeners();
  }

  public get path(): string {
    return this.transport.path;
  }

  public get isOpen(): boolean {
    return this.transport.isOpen;
  }

  public get isExclusive(): boolean {
    return this.exclusiveDepth > 0;
  }

  public async open(): Promise<void> {
    await this.transport.open();
  }

  public async close(): Promise<void> {
    await this.transport.close();
  }

  public dispose(): void {
    this.unsubData?.();
    this.unsubError?.();
    this.unsubClose?.();
    this.unsubData = undefined;
    this.unsubError = undefined;
    this.unsubClose = undefined;
    this.interactiveListeners.clear();
    this.exclusiveEndListeners.clear();
    this.errorListeners.clear();
    this.closeListeners.clear();
    this.bufferWaiters.clear();
  }

  public onInteractiveData(listener: (chunk: Uint8Array) => void): () => void {
    this.interactiveListeners.add(listener);
    return () => {
      this.interactiveListeners.delete(listener);
    };
  }

  public onExclusiveEnd(listener: () => void): () => void {
    this.exclusiveEndListeners.add(listener);
    return () => {
      this.exclusiveEndListeners.delete(listener);
    };
  }

  public onError(listener: (err: Error) => void): () => void {
    this.errorListeners.add(listener);
    return () => {
      this.errorListeners.delete(listener);
    };
  }

  public onClose(listener: () => void): () => void {
    this.closeListeners.add(listener);
    return () => {
      this.closeListeners.delete(listener);
    };
  }

  public async writeInteractive(data: string | Uint8Array): Promise<void> {
    if (this.exclusiveDepth > 0 && !containsInterruptByte(data)) {
      // Wait for ongoing protocol transaction to finish before forwarding normal interactive input.
      // Ctrl-C interrupts bypass the mutex so users can break out of a hung device script immediately.
      await this.mutex.runExclusive(async () => {
        await this.transport.write(data);
      });
      return;
    }
    await this.transport.write(data);
  }

  public async write(data: string | Uint8Array): Promise<void> {
    await this.transport.write(data);
  }

  public async setSignals(signals: { dtr?: boolean; rts?: boolean }): Promise<void> {
    if (this.transport.setSignals) {
      await this.transport.setSignals(signals);
    }
  }

  public async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await this.mutex.runExclusive(async () => {
        this.exclusiveDepth += 1;
        try {
          return await fn();
        } finally {
          this.exclusiveDepth -= 1;
        }
      });
    } finally {
      if (this.exclusiveDepth === 0 && !this.mutex.isLocked()) {
        for (const listener of Array.from(this.exclusiveEndListeners)) {
          listener();
        }
      }
    }
  }

  public clearBuffer(): void {
    this.buffer = '';
  }

  public getBuffer(): string {
    return this.buffer;
  }

  public consumeBuffer(): string {
    const value = this.buffer;
    this.buffer = '';
    return value;
  }

  public waitForPattern(pattern: string, timeoutMs: number): Promise<string> {
    return this.waitForCondition((buf) => buf.includes(pattern), timeoutMs, `pattern "${pattern}"`);
  }

  public waitForCondition(
    predicate: (buffer: string) => boolean,
    timeoutMs: number,
    description = 'expected serial response',
    signal?: AbortSignal,
  ): Promise<string> {
    if (predicate(this.buffer)) {
      return Promise.resolve(this.buffer);
    }

    if (signal?.aborted) {
      const err = new Error(`Cancelled while waiting for ${description} on ${this.path}`);
      err.name = 'AbortError';
      return Promise.reject(err);
    }

    if (!this.transport.isOpen) {
      return Promise.reject(new Error(`Serial port ${this.path} is closed while waiting for ${description}`));
    }

    return new Promise<string>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const cleanup = () => {
        if (timer !== undefined) {
          clearTimeout(timer);
        }
        this.bufferWaiters.delete(check);
        unsubErr();
        unsubCls();
        signal?.removeEventListener('abort', onAbort);
      };

      const check = () => {
        if (settled) {
          return;
        }
        if (predicate(this.buffer)) {
          settled = true;
          cleanup();
          resolve(this.buffer);
        }
      };

      const onErr = (err: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        reject(err);
      };

      const onCls = () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        reject(new Error(`Serial port ${this.path} closed while waiting for ${description}`));
      };

      const onAbort = () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        const err = new Error(`Cancelled while waiting for ${description} on ${this.path}`);
        err.name = 'AbortError';
        reject(err);
      };

      const unsubErr = this.onError(onErr);
      const unsubCls = this.onClose(onCls);
      signal?.addEventListener('abort', onAbort, { once: true });

      if (timeoutMs > 0 && Number.isFinite(timeoutMs)) {
        timer = setTimeout(() => {
          if (settled) {
            return;
          }
          settled = true;
          cleanup();
          const preview = this.buffer.slice(-240);
          reject(
            new Error(
              `Timed out after ${timeoutMs}ms waiting for ${description} on ${this.path}. Recent output: ${JSON.stringify(preview)}`,
            ),
          );
        }, timeoutMs);
      }

      this.bufferWaiters.add(check);
    });
  }

  /**
   * Waits until no new data arrives for `quietMs`, bounded by `maxWaitMs`.
   */
  public waitForIdle(quietMs: number, maxWaitMs: number): Promise<string> {
    return new Promise<string>((resolve) => {
      let lastLen = this.buffer.length;
      let settled = false;

      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(quietTimer);
        clearTimeout(maxTimer);
        this.bufferWaiters.delete(onDataNotify);
        resolve(this.buffer);
      };

      let quietTimer = setTimeout(finish, quietMs);
      const maxTimer = setTimeout(finish, maxWaitMs);

      const onDataNotify = () => {
        if (this.buffer.length !== lastLen) {
          lastLen = this.buffer.length;
          clearTimeout(quietTimer);
          quietTimer = setTimeout(finish, quietMs);
        }
      };

      this.bufferWaiters.add(onDataNotify);
    });
  }

  private attachTransportListeners(): void {
    this.unsubData = this.transport.onData((chunk) => {
      const text = this.decoder.decode(chunk, { stream: true });
      if (text.length > 0) {
        this.buffer += text;
        if (this.buffer.length > MAX_BUFFER_CHARS) {
          this.buffer = this.buffer.slice(this.buffer.length - MAX_BUFFER_CHARS);
        }
        for (const waiter of Array.from(this.bufferWaiters)) {
          waiter();
        }
      }

      if (this.exclusiveDepth === 0) {
        for (const listener of this.interactiveListeners) {
          listener(chunk);
        }
      }
    });

    this.unsubError = this.transport.onError((err) => {
      for (const listener of this.errorListeners) {
        listener(err);
      }
    });

    this.unsubClose = this.transport.onClose(() => {
      for (const listener of this.closeListeners) {
        listener();
      }
    });
  }
}

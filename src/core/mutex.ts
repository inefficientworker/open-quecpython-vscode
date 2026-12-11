/**
 * Lightweight FIFO asynchronous mutex for serializing exclusive protocol
 * transactions against interactive terminal streaming on a shared serial port.
 */
export class AsyncMutex {
  private locked = false;
  private readonly waiters: Array<() => void> = [];

  public isLocked(): boolean {
    return this.locked;
  }

  public acquire(): Promise<() => void> {
    if (!this.locked) {
      this.locked = true;
      return Promise.resolve(this.createReleaser());
    }

    return new Promise<() => void>((resolve) => {
      this.waiters.push(() => {
        resolve(this.createReleaser());
      });
    });
  }

  public async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private createReleaser(): () => void {
    let released = false;
    return () => {
      if (released) {
        return;
      }
      released = true;
      const next = this.waiters.shift();
      if (next) {
        next();
      } else {
        this.locked = false;
      }
    };
  }
}

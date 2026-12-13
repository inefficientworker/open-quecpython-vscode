import { SerialPort } from 'serialport';
import { PortOpenOptions, SerialPortInfo, SerialTransport } from '../types.js';

export function formatSerialError(portPath: string, error: unknown): Error {
  const err = error instanceof Error ? error : new Error(String(error));
  const message = err.message;
  const lower = message.toLowerCase();

  if (lower.includes('eacces') || lower.includes('permission denied')) {
    return new Error(
      `Permission denied opening serial port ${portPath}. On Linux, add your user to the serial group (Arch/Manjaro: "sudo usermod -aG uucp $USER", Ubuntu/Debian/Fedora: "sudo usermod -aG dialout $USER") and re-login. Original error: ${message}`,
    );
  }

  if (
    lower.includes('ebusy') ||
    lower.includes('resource busy') ||
    lower.includes('access is denied') ||
    lower.includes('cannot lock port')
  ) {
    return new Error(
      `Serial port ${portPath} is busy or in use by another application (e.g., ModemManager, minicom, screen, or another terminal). Original error: ${message}`,
    );
  }

  if (lower.includes('enoent') || lower.includes('no such file') || lower.includes('file not found')) {
    return new Error(
      `Serial port ${portPath} was not found. Check that the device is plugged in and refresh ports. Original error: ${message}`,
    );
  }

  return err;
}

export interface WritableDrainablePort {
  readonly isOpen: boolean;
  write(data: Buffer, callback?: (err?: Error | null) => void): unknown;
  drain(callback?: (err?: Error | null) => void): unknown;
  once(event: 'close', listener: () => void): unknown;
  off(event: 'close', listener: () => void): unknown;
}

export function writeAndDrainPort(
  port: WritableDrainablePort,
  portPath: string,
  payload: Buffer,
): Promise<void> {
  if (!port.isOpen) {
    return Promise.reject(new Error(`Cannot write to closed serial port ${portPath}`));
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      port.off('close', onClose);
    };

    const finishResolve = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };

    const finishReject = (err: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(formatSerialError(portPath, err));
    };

    const onClose = () => {
      finishReject(new Error(`Serial port ${portPath} closed during write`));
    };

    port.once('close', onClose);

    port.write(payload, (writeErr) => {
      if (settled) {
        return;
      }
      if (writeErr) {
        finishReject(writeErr);
        return;
      }
      // @serialport/stream's drain() queues on `once('open')` if the port closed
      // between write() and drain(), which would otherwise leave this Promise hanging forever.
      if (!port.isOpen) {
        finishReject(new Error(`Serial port ${portPath} closed before drain`));
        return;
      }
      port.drain((drainErr) => {
        if (settled) {
          return;
        }
        if (drainErr) {
          finishReject(drainErr);
          return;
        }
        finishResolve();
      });
    });
  });
}

export class NodeSerialTransport implements SerialTransport {
  private readonly options: PortOpenOptions;
  private port: SerialPort | undefined;
  private readonly dataListeners = new Set<(chunk: Uint8Array) => void>();
  private readonly errorListeners = new Set<(err: Error) => void>();
  private readonly closeListeners = new Set<() => void>();

  constructor(options: PortOpenOptions) {
    this.options = options;
  }

  public get path(): string {
    return this.options.path;
  }

  public get isOpen(): boolean {
    return Boolean(this.port?.isOpen);
  }

  public static async listPorts(): Promise<SerialPortInfo[]> {
    const ports = await SerialPort.list();
    return ports.map((p) => {
      const record = p as unknown as Record<string, unknown>;
      return {
        path: p.path,
        manufacturer: p.manufacturer,
        serialNumber: p.serialNumber,
        pnpId: p.pnpId,
        locationId: p.locationId,
        vendorId: p.vendorId,
        productId: p.productId,
        friendlyName: typeof record['friendlyName'] === 'string' ? record['friendlyName'] : undefined,
      };
    });
  }

  public async open(): Promise<void> {
    if (this.port?.isOpen) {
      return;
    }

    const serialPort = new SerialPort({
      path: this.options.path,
      baudRate: this.options.baudRate,
      dataBits: this.options.dataBits ?? 8,
      stopBits: this.options.stopBits ?? 1,
      parity: this.options.parity ?? 'none',
      rtscts: this.options.rtscts ?? false,
      autoOpen: false,
    });

    serialPort.on('data', (chunk: Buffer) => {
      const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
      for (const listener of this.dataListeners) {
        listener(bytes);
      }
    });

    serialPort.on('error', (err: Error) => {
      const formatted = formatSerialError(this.options.path, err);
      for (const listener of this.errorListeners) {
        listener(formatted);
      }
    });

    serialPort.on('close', () => {
      this.port = undefined;
      for (const listener of this.closeListeners) {
        listener();
      }
    });

    await new Promise<void>((resolve, reject) => {
      serialPort.open((err) => {
        if (err) {
          reject(formatSerialError(this.options.path, err));
          return;
        }
        resolve();
      });
    });

    this.port = serialPort;

    // @serialport/bindings-cpp's native FDPoller can invoke JS EventEmitter callbacks
    // without draining the V8 microtask checkpoint on modern Node/Electron runtimes,
    // which strands unixRead()'s awaited Promise until the next timer tick.
    // Scheduling a no-op setImmediate on poller emit forces an immediate loop wakeup.
    const bindingPort = (serialPort as unknown as {
      port?: { poller?: { emit?: (...args: unknown[]) => unknown } };
    }).port;
    const poller = bindingPort?.poller;
    if (poller && typeof poller.emit === 'function') {
      const originalEmit = poller.emit.bind(poller);
      poller.emit = (...args: unknown[]) => {
        setImmediate(() => undefined);
        return originalEmit(...args);
      };
    }

    if (this.options.dtr !== undefined || this.options.rts !== undefined) {
      await this.setSignals({
        dtr: this.options.dtr,
        rts: this.options.rts,
      });
    }
  }

  public async close(): Promise<void> {
    const current = this.port;
    if (!current) {
      return;
    }
    this.port = undefined;

    if (!current.isOpen) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      current.close((err) => {
        if (err) {
          reject(formatSerialError(this.options.path, err));
          return;
        }
        resolve();
      });
    });
  }

  public async write(data: string | Uint8Array): Promise<void> {
    const current = this.port;
    if (!current || !current.isOpen) {
      throw new Error(`Cannot write to closed serial port ${this.options.path}`);
    }

    const payload = typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data);
    await writeAndDrainPort(current, this.options.path, payload);
  }

  public async setSignals(signals: { dtr?: boolean; rts?: boolean }): Promise<void> {
    const current = this.port;
    if (!current || !current.isOpen) {
      return;
    }

    await new Promise<void>((resolve, reject) => {
      current.set(signals, (err) => {
        if (err) {
          reject(formatSerialError(this.options.path, err));
          return;
        }
        resolve();
      });
    });
  }

  public onData(listener: (chunk: Uint8Array) => void): () => void {
    this.dataListeners.add(listener);
    return () => {
      this.dataListeners.delete(listener);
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
}

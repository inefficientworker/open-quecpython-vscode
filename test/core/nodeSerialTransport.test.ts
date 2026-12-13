import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import {
  formatSerialError,
  WritableDrainablePort,
  writeAndDrainPort,
} from '../../src/core/transport/nodeSerialTransport.js';

describe('NodeSerialTransport helpers', () => {
  it('formats Linux EACCES permission errors with uucp/dialout instructions', () => {
    const err = formatSerialError('/dev/ttyUSB3', new Error('EACCES: permission denied, open \'/dev/ttyUSB3\''));
    expect(err.message).toContain('/dev/ttyUSB3');
    expect(err.message).toContain('uucp');
    expect(err.message).toContain('dialout');
  });

  it('formats EBUSY and ENOENT errors cleanly', () => {
    const busy = formatSerialError('/dev/ttyUSB1', new Error('EBUSY: resource busy or locked'));
    expect(busy.message).toContain('busy or in use');

    const missing = formatSerialError('/dev/ttyUSB9', new Error('ENOENT: no such file or directory'));
    expect(missing.message).toContain('was not found');
  });

  it('rejects instead of hanging when port closes between write() and drain()', async () => {
    const emitter = new EventEmitter();
    let open = true;
    let drainCalled = false;

    const fakePort: WritableDrainablePort = {
      get isOpen() {
        return open;
      },
      write(_data, cb) {
        open = false;
        cb?.(null);
      },
      drain() {
        drainCalled = true;
      },
      once(event, listener) {
        emitter.once(event, listener);
      },
      off(event, listener) {
        emitter.off(event, listener);
      },
    };

    await expect(writeAndDrainPort(fakePort, '/dev/ttyUSB3', Buffer.from('hi'))).rejects.toThrow(
      'closed before drain',
    );
    expect(drainCalled).toBe(false);
    expect(emitter.listenerCount('close')).toBe(0);
  });

  it('rejects instead of hanging when port emits close while drain() is pending', async () => {
    const emitter = new EventEmitter();

    const fakePort: WritableDrainablePort = {
      isOpen: true,
      write(_data, cb) {
        cb?.(null);
      },
      drain() {
        // Simulate @serialport/stream drain never invoking callback after close
        setTimeout(() => emitter.emit('close'), 10);
      },
      once(event, listener) {
        emitter.once(event, listener);
      },
      off(event, listener) {
        emitter.off(event, listener);
      },
    };

    await expect(writeAndDrainPort(fakePort, '/dev/ttyUSB3', Buffer.from('hi'))).rejects.toThrow(
      'closed during write',
    );
    expect(emitter.listenerCount('close')).toBe(0);
  });
});

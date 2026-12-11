import { describe, expect, it } from 'vitest';
import { formatSerialError } from '../../src/core/transport/nodeSerialTransport.js';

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
});

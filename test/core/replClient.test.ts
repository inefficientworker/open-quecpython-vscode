import { describe, expect, it } from 'vitest';
import { AdaptiveReplClient } from '../../src/core/replClient.js';
import { SerialSession } from '../../src/core/serialSession.js';
import { MockQuecPythonDevice } from '../mocks/mockQuecPythonDevice.js';

describe('AdaptiveReplClient', () => {
  it('executes code via Raw REPL in auto mode when supported', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, { mode: 'auto', rawProbeTimeoutMs: 300 });
    const res = await repl.exec("print('hello quecpython')");

    expect(res.success).toBe(true);
    expect(res.modeUsed).toBe('raw');
    expect(res.stdout).toBe('hello quecpython\n');
    expect(res.stderr).toBe('');
    expect(repl.getActiveMode()).toBe('raw');

    await session.close();
  });

  it('captures tracebacks and errors in Raw REPL', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, { mode: 'raw' });
    const res = await repl.exec('1 / 0');

    expect(res.success).toBe(false);
    expect(res.modeUsed).toBe('raw');
    expect(res.stderr).toContain('ZeroDivisionError');

    await session.close();
  });

  it('automatically falls back to Friendly Paste REPL when Raw REPL is unsupported', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: false,
      supportsPasteMode: true,
      echoFriendly: true,
    });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, {
      mode: 'auto',
      rawProbeTimeoutMs: 120,
      commandTimeoutMs: 1500,
    });

    const first = await repl.exec("print('fallback works')");
    expect(first.success).toBe(true);
    expect(first.modeUsed).toBe('friendly');
    expect(first.stdout).toBe('fallback works\n');
    expect(repl.getActiveMode()).toBe('friendly');

    // Subsequent call uses cached friendly mode directly without Raw REPL probe delay
    const second = await repl.exec('print(1 + 1)');
    expect(second.success).toBe(true);
    expect(second.modeUsed).toBe('friendly');
    expect(second.stdout).toBe('2\n');

    // Error handling in Friendly Paste REPL
    const errRes = await repl.exec('1 / 0');
    expect(errRes.success).toBe(false);
    expect(errRes.modeUsed).toBe('friendly');
    expect(errRes.stderr).toContain('ZeroDivisionError');

    await session.close();
  });

  it('falls back to single-line Friendly REPL when both Raw and Paste mode are disabled', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: false,
      supportsPasteMode: false,
      echoFriendly: true,
    });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, {
      mode: 'friendly',
      commandTimeoutMs: 1500,
    });

    const ok = await repl.exec("print('line mode ok')");
    expect(ok.success).toBe(true);
    expect(ok.stdout).toBe('line mode ok\n');

    const fail = await repl.exec('1 / 0');
    expect(fail.success).toBe(false);
    expect(fail.stderr).toContain('ZeroDivisionError');

    await session.close();
  });

  it('pauses interactive terminal forwarding while exclusive REPL protocol commands run', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true, chunkEmitSize: 3 });
    const session = new SerialSession(device);
    await session.open();

    const interactiveChunks: string[] = [];
    const decoder = new TextDecoder();
    session.onInteractiveData((chunk) => {
      interactiveChunks.push(decoder.decode(chunk));
    });

    const repl = new AdaptiveReplClient(session, { mode: 'auto' });

    // Before exclusive command, unsolicited device output reaches interactive listener
    device.emitIncoming('boot log\r\n>>> ');
    expect(interactiveChunks.join('')).toContain('boot log');

    interactiveChunks.length = 0;
    const res = await repl.exec("print('secret protocol output')");
    expect(res.stdout).toBe('secret protocol output\n');

    // Protocol bytes (OK...\x04\x04>) must NOT leak into interactive terminal
    expect(interactiveChunks.join('')).toBe('');

    // After exclusive operation completes, interactive listener receives output again
    device.emitIncoming('afterwards\r\n');
    expect(interactiveChunks.join('')).toContain('afterwards');

    await session.close();
  });

  it('runs remote file via runFile()', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    device.seedFile('/usr/hello.py', "print('from /usr/hello.py')");
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session);
    const res = await repl.runFile('/usr/hello.py');

    expect(res.success).toBe(true);
    expect(res.stdout).toBe('from /usr/hello.py\n');

    await session.close();
  });
});

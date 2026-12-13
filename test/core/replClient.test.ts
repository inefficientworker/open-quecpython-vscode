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

  it('absorbs delayed Ctrl-B welcome banner so it does not leak into interactive REPL', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: true,
      ctrlBDelayMs: 80,
      ctrlBBanner: '\r\nMicroPython v1.12 on QuecPython\r\nType "help()" for more information.\r\n>>> ',
    });
    const session = new SerialSession(device);
    await session.open();

    const interactiveChunks: string[] = [];
    const decoder = new TextDecoder();
    session.onInteractiveData((chunk) => {
      interactiveChunks.push(decoder.decode(chunk));
    });

    const repl = new AdaptiveReplClient(session, { mode: 'auto' });
    const res = await repl.exec("print('clean')");

    expect(res.success).toBe(true);
    expect(res.stdout).toBe('clean\n');

    await new Promise((r) => setTimeout(r, 120));
    expect(interactiveChunks.join('')).toBe('');

    await session.close();
  });

  it('interrupts running script on timeout and does not leak welcome banner into interactive REPL', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: true,
      ctrlBDelayMs: 50,
      ctrlBBanner: '\r\nMicroPython v1.12 on QuecPython\r\nType "help()" for more information.\r\n>>> ',
    });
    const session = new SerialSession(device);
    await session.open();

    const interactiveChunks: string[] = [];
    const decoder = new TextDecoder();
    session.onInteractiveData((chunk) => {
      interactiveChunks.push(decoder.decode(chunk));
    });

    const repl = new AdaptiveReplClient(session, { mode: 'auto', commandTimeoutMs: 60 });
    await expect(repl.exec('__MOCK_SLOW_STREAM__')).rejects.toThrow('Timed out');

    await new Promise((r) => setTimeout(r, 180));
    expect(interactiveChunks.join('')).toBe('');

    await session.close();
  });

  it('supports timeoutMs: 0 with live onStdout streaming for long-running scripts', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: true,
      ctrlBDelayMs: 50,
      ctrlBBanner: '\r\nMicroPython v1.12 on QuecPython\r\nType "help()" for more information.\r\n>>> ',
    });
    const session = new SerialSession(device);
    await session.open();

    const interactiveChunks: string[] = [];
    const decoder = new TextDecoder();
    session.onInteractiveData((chunk) => {
      interactiveChunks.push(decoder.decode(chunk));
    });

    const streamed: string[] = [];
    const repl = new AdaptiveReplClient(session, { mode: 'auto', commandTimeoutMs: 50 });
    const res = await repl.exec('__MOCK_SLOW_STREAM__', {
      timeoutMs: 0,
      onStdout: (chunk) => streamed.push(chunk),
    });

    expect(res.success).toBe(true);
    expect(res.stdout).toBe('Heartbeat 1\nHeartbeat 2\n');
    expect(streamed.join('')).toBe('Heartbeat 1\nHeartbeat 2\n');
    expect(interactiveChunks.join('')).toBe('');

    await session.close();
  });

  it('cancels long-running script cleanly via AbortSignal without leaking welcome banner', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: true,
      ctrlBDelayMs: 50,
      ctrlBBanner: '\r\nMicroPython v1.12 on QuecPython\r\nType "help()" for more information.\r\n>>> ',
    });
    const session = new SerialSession(device);
    await session.open();

    const interactiveChunks: string[] = [];
    const decoder = new TextDecoder();
    session.onInteractiveData((chunk) => {
      interactiveChunks.push(decoder.decode(chunk));
    });

    const repl = new AdaptiveReplClient(session, { mode: 'auto' });
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 60);

    await expect(
      repl.exec('__MOCK_SLOW_STREAM__', { timeoutMs: 0, signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });

    await new Promise((r) => setTimeout(r, 150));
    expect(interactiveChunks.join('')).toBe('');

    await session.close();
  });

  it('does not cache friendly mode when an unresponsive device times out during auto detection', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    device.unresponsive = true;
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, {
      mode: 'auto',
      rawProbeTimeoutMs: 60,
      commandTimeoutMs: 120,
    });

    await expect(repl.exec("print('busy')")).rejects.toThrow('Timed out');
    expect(repl.getActiveMode()).toBeUndefined();

    // Once the device becomes responsive again, auto mode still detects and uses Raw REPL
    device.unresponsive = false;
    const res = await repl.exec("print('recovered')");
    expect(res.success).toBe(true);
    expect(res.modeUsed).toBe('raw');
    expect(res.stdout).toBe('recovered\n');
    expect(repl.getActiveMode()).toBe('raw');

    await session.close();
  });

  it('keeps detected raw mode and fails fast without friendly fallback when device later becomes busy', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, {
      mode: 'auto',
      rawProbeTimeoutMs: 80,
      commandTimeoutMs: 1000,
    });

    const first = await repl.exec("print('ok')");
    expect(first.modeUsed).toBe('raw');
    expect(repl.getActiveMode()).toBe('raw');

    device.unresponsive = true;
    const startedAt = Date.now();
    await expect(repl.exec("print('blocked')")).rejects.toThrow('did not respond to Raw REPL');
    const elapsedMs = Date.now() - startedAt;

    // Must not downgrade to friendly mode or wait for the 1000ms friendly timeout
    expect(repl.getActiveMode()).toBe('raw');
    expect(elapsedMs).toBeLessThan(600);

    await session.close();
  });

  it('allows interactive Ctrl-C to bypass the exclusive mutex immediately', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    let releaseExclusive!: () => void;
    const exclusiveDone = session.runExclusive(
      () =>
        new Promise<void>((resolve) => {
          releaseExclusive = resolve;
        }),
    );

    // Wait a tick for exclusive lock acquisition
    await new Promise((r) => setTimeout(r, 10));
    expect(session.isExclusive).toBe(true);

    // Normal interactive input queues behind the mutex
    let normalSent = false;
    const normalWrite = session.writeInteractive('x').then(() => {
      normalSent = true;
    });

    // Ctrl-C must bypass the mutex immediately
    await session.writeInteractive('\x03');
    expect(device.receivedWrites).toContain('\x03');
    expect(normalSent).toBe(false);

    releaseExclusive();
    await Promise.all([exclusiveDone, normalWrite]);
    expect(normalSent).toBe(true);

    await session.close();
  });
});

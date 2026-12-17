import { describe, expect, it, vi } from 'vitest';
import { AdaptiveReplClient } from '../../src/core/replClient.js';
import { SerialSession } from '../../src/core/serialSession.js';
import { MockQuecPythonDevice } from '../mocks/mockQuecPythonDevice.js';

vi.mock('vscode', () => {
  class MockEventEmitter<T> {
    private readonly listeners = new Set<(e: T) => void>();

    public readonly event = (listener: (e: T) => void) => {
      this.listeners.add(listener);
      return {
        dispose: () => {
          this.listeners.delete(listener);
        },
      };
    };

    public fire(data: T): void {
      for (const listener of Array.from(this.listeners)) {
        listener(data);
      }
    }

    public dispose(): void {
      this.listeners.clear();
    }
  }

  const formatL10n = (message: string, ...args: unknown[]): string => {
    let result = message;
    for (let i = 0; i < args.length; i += 1) {
      result = result.split(`{${i}}`).join(String(args[i]));
    }
    return result;
  };

  return {
    EventEmitter: MockEventEmitter,
    l10n: {
      t: formatL10n,
    },
  };
});

import * as vscode from 'vscode';
import type { ConnectionManager } from '../../src/vscode/connectionManager.js';
import { ReplPseudoterminal } from '../../src/vscode/terminals/replTerminal.js';

function createFakeConnectionManager(initialSession?: SerialSession) {
  const changeEmitter = new vscode.EventEmitter<void>();
  let session = initialSession;

  const manager = {
    onDidChangeConnection: changeEmitter.event,
    getReplSession: () => session,
    getReplPortPath: () => session?.path,
    getReplBaudRate: () => 115200,
  } as unknown as ConnectionManager;

  return {
    manager,
    setSession(next: SerialSession | undefined) {
      session = next;
      changeEmitter.fire();
    },
    dispose() {
      changeEmitter.dispose();
    },
  };
}

async function waitForOutput(chunks: string[], predicate: (joined: string) => boolean, timeoutMs = 1000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const joined = chunks.join('');
    if (predicate(joined)) {
      return joined;
    }
    await new Promise((r) => setTimeout(r, 15));
  }
  return chunks.join('');
}

describe('ReplPseudoterminal initial prompt poke', () => {
  it('automatically sends CR and displays >>> on initial connect', async () => {
    const device = new MockQuecPythonDevice();
    const session = new SerialSession(device);
    await session.open();

    const fakeConn = createFakeConnectionManager(session);
    const pty = new ReplPseudoterminal(fakeConn.manager);
    const output: string[] = [];
    pty.onDidWrite((text) => output.push(text));

    pty.open();

    const text = await waitForOutput(output, (s) => s.includes('>>> '));
    expect(text).toContain('Open QuecPython REPL connected');
    expect(text).toContain('>>> ');
    expect(device.receivedWrites).toEqual(['\r']);

    pty.close();
    fakeConn.dispose();
    await session.close();
  });

  it('automatically sends CR and displays >>> on reconnect when terminal is already open', async () => {
    const fakeConn = createFakeConnectionManager(undefined);
    const pty = new ReplPseudoterminal(fakeConn.manager);
    const output: string[] = [];
    pty.onDidWrite((text) => output.push(text));

    pty.open();

    const device = new MockQuecPythonDevice();
    const session = new SerialSession(device);
    await session.open();

    fakeConn.setSession(session);

    const text = await waitForOutput(output, (s) => s.includes('>>> '));
    expect(text).toContain('>>> ');
    expect(device.receivedWrites).toEqual(['\r']);

    pty.close();
    fakeConn.dispose();
    await session.close();
  });

  it('still displays >>> after an immediate exclusive protocol operation (e.g. initial FS refresh)', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, { mode: 'raw' });
    const fakeConn = createFakeConnectionManager(session);
    const pty = new ReplPseudoterminal(fakeConn.manager);
    const output: string[] = [];
    pty.onDidWrite((text) => output.push(text));

    pty.open();

    // Immediately trigger exclusive REPL operations right after connecting,
    // simulating DeviceFsTreeProvider refreshing /usr on connect.
    await Promise.all([
      repl.exec("print('first')"),
      repl.exec("print('second')"),
    ]);

    const text = await waitForOutput(output, (s) => s.includes('>>> '));
    expect(text).toContain('>>> ');

    pty.close();
    fakeConn.dispose();
    await session.close();
  });

  it('does not inject CR if user already typed input before the poke timer fires', async () => {
    const device = new MockQuecPythonDevice();
    const session = new SerialSession(device);
    await session.open();

    const fakeConn = createFakeConnectionManager(session);
    const pty = new ReplPseudoterminal(fakeConn.manager);
    pty.open();

    pty.handleInput('a');
    await new Promise((r) => setTimeout(r, 120));

    expect(device.receivedWrites).toEqual(['a']);

    pty.close();
    fakeConn.dispose();
    await session.close();
  });

  it('fires SerialSession.onExclusiveEnd only once when queued exclusive operations finish', async () => {
    const device = new MockQuecPythonDevice();
    const session = new SerialSession(device);
    await session.open();

    let endCount = 0;
    session.onExclusiveEnd(() => {
      endCount += 1;
    });

    await Promise.all([
      session.runExclusive(async () => {
        await new Promise((r) => setTimeout(r, 20));
      }),
      session.runExclusive(async () => {
        await new Promise((r) => setTimeout(r, 20));
      }),
    ]);

    expect(endCount).toBe(1);

    await session.close();
  });
});

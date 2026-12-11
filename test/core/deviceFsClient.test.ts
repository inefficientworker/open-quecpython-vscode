import { describe, expect, it } from 'vitest';
import {
  basenameRemote,
  DeviceFsClient,
  dirnameRemote,
  joinRemotePath,
  normalizeRemotePath,
} from '../../src/core/deviceFsClient.js';
import { AdaptiveReplClient } from '../../src/core/replClient.js';
import { SerialSession } from '../../src/core/serialSession.js';
import { MockQuecPythonDevice } from '../mocks/mockQuecPythonDevice.js';

describe('DeviceFsClient', () => {
  it('normalizes and joins POSIX remote paths safely', () => {
    expect(normalizeRemotePath('usr\\app//main.py')).toBe('/usr/app/main.py');
    expect(normalizeRemotePath('/usr/./sub/../main.py')).toBe('/usr/main.py');
    expect(normalizeRemotePath('/')).toBe('/');
    expect(joinRemotePath('/usr', 'lib', 'mod.py')).toBe('/usr/lib/mod.py');
    expect(dirnameRemote('/usr/lib/mod.py')).toBe('/usr/lib');
    expect(dirnameRemote('/usr')).toBe('/');
    expect(basenameRemote('/usr/lib/mod.py')).toBe('mod.py');
  });

  it('uploads, lists, stats, downloads, renames, and deletes files and folders (Raw REPL)', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session);
    const fsClient = new DeviceFsClient(repl, 128);

    // Binary payload spanning multiple chunks + UTF-8 content
    const binaryPayload = new Uint8Array(400);
    for (let i = 0; i < binaryPayload.length; i += 1) {
      binaryPayload[i] = (i * 13) % 256;
    }

    const uploadProgress: number[] = [];
    await fsClient.writeFile('/usr/app/data.bin', binaryPayload, {
      chunkSize: 128,
      onProgress: (p) => {
        if (p.percent !== undefined) {
          uploadProgress.push(p.percent);
        }
      },
    });
    expect(uploadProgress[uploadProgress.length - 1]).toBe(100);

    const utf8Text = 'print("你好 QuecPython 🚀")\n';
    await fsClient.writeFile('/usr/app/main.py', new TextEncoder().encode(utf8Text));

    const entries = await fsClient.listDir('/usr/app');
    expect(entries).toEqual([
      { name: 'data.bin', path: '/usr/app/data.bin', type: 'file', size: 400 },
      { name: 'main.py', path: '/usr/app/main.py', type: 'file', size: Buffer.byteLength(utf8Text) },
    ]);

    const statBin = await fsClient.stat('/usr/app/data.bin');
    expect(statBin).toEqual({
      name: 'data.bin',
      path: '/usr/app/data.bin',
      type: 'file',
      size: 400,
    });
    expect(await fsClient.stat('/usr/app/missing.txt')).toBeNull();

    const downloaded = await fsClient.readFile('/usr/app/data.bin', { chunkSize: 100 });
    expect(downloaded).toEqual(binaryPayload);

    const downloadedMain = await fsClient.readFile('/usr/app/main.py');
    expect(new TextDecoder().decode(downloadedMain)).toBe(utf8Text);

    await fsClient.rename('/usr/app/main.py', '/usr/app/boot.py');
    expect(await fsClient.stat('/usr/app/main.py')).toBeNull();
    expect(await fsClient.stat('/usr/app/boot.py')).not.toBeNull();

    await fsClient.removeFile('/usr/app/data.bin');
    await fsClient.removeDir('/usr/app', true);
    expect(await fsClient.stat('/usr/app')).toBeNull();

    await session.close();
  });

  it('works identically over Friendly Paste REPL fallback', async () => {
    const device = new MockQuecPythonDevice({
      supportsRawRepl: false,
      supportsPasteMode: true,
    });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session, {
      mode: 'auto',
      rawProbeTimeoutMs: 100,
      commandTimeoutMs: 1500,
    });
    const fsClient = new DeviceFsClient(repl, 64);

    const content = new TextEncoder().encode('x = 123\nprint("friendly fs")\n');
    await fsClient.writeFile('/usr/test.py', content);
    const readBack = await fsClient.readFile('/usr/test.py');
    expect(readBack).toEqual(content);

    const list = await fsClient.listDir('/usr');
    expect(list.some((e) => e.name === 'test.py')).toBe(true);

    await session.close();
  });

  it('handles empty 0-byte files cleanly', async () => {
    const device = new MockQuecPythonDevice({ supportsRawRepl: true });
    const session = new SerialSession(device);
    await session.open();

    const repl = new AdaptiveReplClient(session);
    const fsClient = new DeviceFsClient(repl);

    await fsClient.writeFile('/usr/empty.txt', new Uint8Array(0));
    const stat = await fsClient.stat('/usr/empty.txt');
    expect(stat).toEqual({
      name: 'empty.txt',
      path: '/usr/empty.txt',
      type: 'file',
      size: 0,
    });

    const data = await fsClient.readFile('/usr/empty.txt');
    expect(data.byteLength).toBe(0);

    await session.close();
  });
});

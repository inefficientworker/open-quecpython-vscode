import { describe, expect, it } from 'vitest';
import { AtClient, COMMON_AT_COMMANDS } from '../../src/core/atClient.js';
import { SerialSession } from '../../src/core/serialSession.js';
import { MockQuecPythonDevice } from '../mocks/mockQuecPythonDevice.js';

describe('AtClient', () => {
  it('sends AT commands and parses multi-line responses until OK', async () => {
    const device = new MockQuecPythonDevice({ kind: 'at', ateEcho: true });
    const session = new SerialSession(device);
    await session.open();

    const at = new AtClient(session, 1000);

    const ping = await at.sendCommand('AT');
    expect(ping.status).toBe('OK');
    expect(ping.lines).toEqual([]);

    const ati = await at.sendCommand('ATI');
    expect(ati.status).toBe('OK');
    expect(ati.lines).toEqual(['Quectel', 'EC800M', 'Revision: EC800MCNLEAR06A01M08']);

    const csq = await at.sendCommand('AT+CSQ');
    expect(csq.status).toBe('OK');
    expect(csq.lines).toEqual(['+CSQ: 24,99']);

    await session.close();
  });

  it('detects ERROR, +CME ERROR, +CMS ERROR, and TIMEOUT', async () => {
    const device = new MockQuecPythonDevice({ kind: 'at', ateEcho: false });
    const session = new SerialSession(device);
    await session.open();

    const at = new AtClient(session, 150);

    const err = await at.sendCommand('AT+ERR');
    expect(err.status).toBe('ERROR');
    expect(err.errorCode).toBe('ERROR');

    const cme = await at.sendCommand('AT+CME_FAIL');
    expect(cme.status).toBe('ERROR');
    expect(cme.errorCode).toBe('100');

    const cms = await at.sendCommand('AT+CMS_FAIL');
    expect(cms.status).toBe('ERROR');
    expect(cms.errorCode).toBe('500');

    const timeout = await at.sendCommand('AT+HANG', 120);
    expect(timeout.status).toBe('TIMEOUT');

    await session.close();
  });

  it('aborts waiting when AbortSignal fires', async () => {
    const device = new MockQuecPythonDevice({ kind: 'at', ateEcho: false });
    const session = new SerialSession(device);
    await session.open();

    const at = new AtClient(session, 5000);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 30);

    await expect(at.sendCommand('AT+HANG', 0, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    await session.close();
  });

  it('exposes curated Quectel AT presets', () => {
    expect(COMMON_AT_COMMANDS.length).toBeGreaterThan(5);
    expect(COMMON_AT_COMMANDS.some((c) => c.command === 'ATI')).toBe(true);
    expect(COMMON_AT_COMMANDS.some((c) => c.command === 'AT+CSQ')).toBe(true);
  });
});

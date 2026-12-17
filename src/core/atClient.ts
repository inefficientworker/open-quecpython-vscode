import { SerialSession } from './serialSession.js';
import { AtCommandPreset, AtCommandResponse } from './types.js';

export const COMMON_AT_COMMANDS: AtCommandPreset[] = [
  { command: 'AT', label: 'AT', description: 'Check AT port responsiveness' },
  { command: 'ATI', label: 'ATI', description: 'Module manufacturer, model & revision' },
  { command: 'AT+QVERSION', label: 'AT+QVERSION', description: 'Quectel firmware version details' },
  { command: 'AT+GMR', label: 'AT+GMR', description: 'Firmware revision string' },
  { command: 'AT+CGSN', label: 'AT+CGSN', description: 'Query IMEI' },
  { command: 'AT+CPIN?', label: 'AT+CPIN?', description: 'Check SIM card PIN status' },
  { command: 'AT+QCCID', label: 'AT+QCCID', description: 'Read SIM ICCID' },
  { command: 'AT+CSQ', label: 'AT+CSQ', description: 'Signal quality (RSSI, BER)' },
  { command: 'AT+CREG?', label: 'AT+CREG?', description: 'CS network registration status' },
  { command: 'AT+CEREG?', label: 'AT+CEREG?', description: 'LTE/EPS network registration status' },
  { command: 'AT+CGATT?', label: 'AT+CGATT?', description: 'PS attach status' },
  { command: 'AT+COPS?', label: 'AT+COPS?', description: 'Current operator selection' },
  { command: 'AT+CGPADDR', label: 'AT+CGPADDR', description: 'Show PDP context IP addresses' },
  { command: 'AT+CFUN?', label: 'AT+CFUN?', description: 'Query phone functionality level' },
  { command: 'AT+CFUN=1,1', label: 'AT+CFUN=1,1', description: 'Reboot module' },
];

function splitLinesTrimmed(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line).trim())
    .filter((line) => line.length > 0);
}

function classifyTerminalLine(line: string): { terminal: boolean; status?: 'OK' | 'ERROR'; errorCode?: string } {
  if (line === 'OK') {
    return { terminal: true, status: 'OK' };
  }
  if (line === 'ERROR' || line === 'NO CARRIER' || line === 'COMMAND NOT SUPPORT') {
    return { terminal: true, status: 'ERROR', errorCode: line };
  }
  if (line.startsWith('+CME ERROR:')) {
    return { terminal: true, status: 'ERROR', errorCode: line.slice('+CME ERROR:'.length).trim() };
  }
  if (line.startsWith('+CMS ERROR:')) {
    return { terminal: true, status: 'ERROR', errorCode: line.slice('+CMS ERROR:'.length).trim() };
  }
  return { terminal: false };
}

export class AtClient {
  private readonly session: SerialSession;
  private readonly defaultTimeoutMs: number;

  constructor(session: SerialSession, defaultTimeoutMs = 5000) {
    this.session = session;
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  public async sendCommand(
    command: string,
    timeoutMs?: number,
    signal?: AbortSignal,
  ): Promise<AtCommandResponse> {
    const trimmed = command.trim();
    const effectiveTimeout = timeoutMs ?? this.defaultTimeoutMs;

    return this.session.runExclusive(async () => {
      this.session.clearBuffer();
      await this.session.write(trimmed + '\r\n');

      try {
        const raw = await this.session.waitForCondition((buf) => {
          // Only consider complete lines (ending with \n or \r)
          const hasLineBreak = buf.endsWith('\n') || buf.endsWith('\r');
          if (!hasLineBreak) {
            return false;
          }
          const lines = splitLinesTrimmed(buf);
          for (const line of lines) {
            if (classifyTerminalLine(line).terminal) {
              return true;
            }
          }
          return false;
        }, effectiveTimeout, `AT response for "${trimmed}"`, signal);

        const lines = splitLinesTrimmed(raw);
        const filtered =
          lines.length > 0 && lines[0].toUpperCase() === trimmed.toUpperCase()
            ? lines.slice(1)
            : lines;

        let status: 'OK' | 'ERROR' = 'OK';
        let errorCode: string | undefined;
        const payloadLines: string[] = [];

        for (const line of filtered) {
          const term = classifyTerminalLine(line);
          if (term.terminal) {
            status = term.status ?? 'OK';
            errorCode = term.errorCode;
            break;
          }
          payloadLines.push(line);
        }

        return {
          command: trimmed,
          lines: payloadLines,
          raw,
          status,
          errorCode,
        };
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Timed out')) {
          const raw = this.session.consumeBuffer();
          return {
            command: trimmed,
            lines: splitLinesTrimmed(raw),
            raw,
            status: 'TIMEOUT',
          };
        }
        throw err;
      }
    });
  }
}

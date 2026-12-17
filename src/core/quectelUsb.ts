import {
  ClassifiedSerialPort,
  QuectelPortRole,
  RememberedSerialPort,
  SerialPortInfo,
} from './types.js';

export const QUECTEL_VENDOR_ID = '2c7c';

const QUECTEL_PRODUCT_MAP: Record<string, string> = {
  '6002': 'EC800M / EC600M',
  '6001': 'EC600S / EC600N / EC800N',
  '6005': 'EC800M / EC600M (RNDIS)',
  '6026': 'EC200T / EC200S',
  '0901': 'EC600U / EC200U',
  '0902': 'EC600U / EC200U',
  '0904': 'EG915U / EC200U',
  '0125': 'EC25 / EG25',
  '0121': 'EC21',
  '0700': 'BG95 / BG77',
  '0306': 'EG06 / EP06',
  '0512': 'EM12',
};

const USB_UART_VENDOR_MAP: Record<string, string> = {
  '10c4': 'Silicon Labs CP210x',
  '1a86': 'WCH CH340/CH341/CH9102',
  '0403': 'FTDI USB-UART',
  '067b': 'Prolific PL2303',
};

function normalizeHexId(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  let trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith('0x')) {
    trimmed = trimmed.slice(2);
  }
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed.padStart(4, '0');
}

function normalizeSerialNumber(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createRememberedSerialPort(port: SerialPortInfo): RememberedSerialPort {
  return {
    path: port.path,
    vendorId: normalizeHexId(port.vendorId),
    productId: normalizeHexId(port.productId),
    serialNumber: normalizeSerialNumber(port.serialNumber),
  };
}

export function matchesRememberedSerialPort(
  remembered: RememberedSerialPort,
  candidate: SerialPortInfo,
): boolean {
  if (remembered.path !== candidate.path) {
    return false;
  }
  return (
    normalizeHexId(remembered.vendorId) === normalizeHexId(candidate.vendorId) &&
    normalizeHexId(remembered.productId) === normalizeHexId(candidate.productId) &&
    normalizeSerialNumber(remembered.serialNumber) === normalizeSerialNumber(candidate.serialNumber)
  );
}

function isHexChar(ch: string): boolean {
  return (
    (ch >= '0' && ch <= '9') ||
    (ch >= 'a' && ch <= 'f') ||
    (ch >= 'A' && ch <= 'F')
  );
}

function readTwoHexDigits(text: string, startIndex: number): string | undefined {
  if (startIndex + 2 > text.length) {
    return undefined;
  }
  const a = text[startIndex];
  const b = text[startIndex + 1];
  if (isHexChar(a) && isHexChar(b)) {
    return (a + b).toLowerCase();
  }
  return undefined;
}

/**
 * Extracts USB interface number (e.g., "02", "03", "04", "20") from pnpId or locationId
 * without using regular expressions.
 */
export function extractInterfaceNumber(port: SerialPortInfo): string | undefined {
  const pnp = port.pnpId ?? '';
  if (pnp.length > 0) {
    const lowerPnp = pnp.toLowerCase();

    const ifIdx = lowerPnp.indexOf('-if');
    if (ifIdx !== -1) {
      const hex = readTwoHexDigits(lowerPnp, ifIdx + 3);
      if (hex) {
        return hex;
      }
    }

    const miIdx = lowerPnp.indexOf('mi_');
    if (miIdx !== -1) {
      const hex = readTwoHexDigits(lowerPnp, miIdx + 3);
      if (hex) {
        return hex;
      }
    }
  }

  const loc = port.locationId ?? '';
  if (loc.includes(':')) {
    const colonIdx = loc.lastIndexOf(':');
    const afterColon = loc.slice(colonIdx + 1);
    const dotIdx = afterColon.indexOf('.');
    if (dotIdx !== -1) {
      const ifaceRaw = afterColon.slice(dotIdx + 1).trim();
      if (ifaceRaw.length > 0 && ifaceRaw.length <= 2) {
        const padded = ifaceRaw.padStart(2, '0').toLowerCase();
        if (isHexChar(padded[0]) && isHexChar(padded[1])) {
          return padded;
        }
      }
    }
  }

  return undefined;
}

function inferQuectelRole(
  productId: string | undefined,
  interfaceNumber: string | undefined,
  friendlyName: string | undefined,
): { roleHint: QuectelPortRole; roleConfidence: 'high' | 'medium' | 'low'; roleLabel: string } {
  const friendlyLower = (friendlyName ?? '').toLowerCase();

  if (friendlyLower.includes('repl') || friendlyLower.includes('quecpython')) {
    return { roleHint: 'repl', roleConfidence: 'high', roleLabel: 'REPL?' };
  }
  if (friendlyLower.includes('at port') || friendlyLower.includes('usb at')) {
    return { roleHint: 'at', roleConfidence: 'high', roleLabel: 'AT?' };
  }
  if (friendlyLower.includes('diag') || friendlyLower.includes('dm port')) {
    return { roleHint: 'diag', roleConfidence: 'high', roleLabel: 'DIAG?' };
  }
  if (friendlyLower.includes('modem') || friendlyLower.includes('nmea')) {
    return { roleHint: 'modem', roleConfidence: 'medium', roleLabel: 'Modem?' };
  }

  // Standard QuecPython EC800M/EC600M/EC600N/EC800N USB composition hints
  if (interfaceNumber === '20') {
    return { roleHint: 'repl', roleConfidence: 'high', roleLabel: 'REPL?' };
  }
  if (interfaceNumber === '03') {
    return { roleHint: 'at', roleConfidence: 'high', roleLabel: 'AT?' };
  }
  if (interfaceNumber === '02') {
    return { roleHint: 'diag', roleConfidence: 'high', roleLabel: 'DIAG?' };
  }
  if (interfaceNumber === '04') {
    return { roleHint: 'modem', roleConfidence: 'medium', roleLabel: 'Modem?' };
  }

  // Unisoc-based EC600U/EC200U (0901/0902) typically exposes multiple CDC/vendor ports:
  // if05/if06 often carry AT/REPL depending on firmware composition.
  if (productId === '0901' || productId === '0902' || productId === '0904') {
    if (interfaceNumber === '06') {
      return { roleHint: 'repl', roleConfidence: 'medium', roleLabel: 'REPL?' };
    }
    if (interfaceNumber === '05') {
      return { roleHint: 'at', roleConfidence: 'medium', roleLabel: 'AT?' };
    }
    if (interfaceNumber === '04') {
      return { roleHint: 'diag', roleConfidence: 'low', roleLabel: 'DIAG?' };
    }
  }

  return { roleHint: 'unknown', roleConfidence: 'low', roleLabel: 'Quectel Serial' };
}

function buildDeviceGroupKey(
  port: SerialPortInfo,
  vid: string | undefined,
  pid: string | undefined,
): string {
  if (vid && pid) {
    if (port.serialNumber && port.serialNumber.trim().length > 0) {
      return `${vid}:${pid}:${port.serialNumber.trim()}`;
    }
    if (port.locationId && port.locationId.includes(':')) {
      const usbBusPath = port.locationId.slice(0, port.locationId.indexOf(':'));
      return `${vid}:${pid}:${usbBusPath}`;
    }
    return `${vid}:${pid}`;
  }
  return `path:${port.path}`;
}

export function classifySerialPort(port: SerialPortInfo): ClassifiedSerialPort {
  const vid = normalizeHexId(port.vendorId);
  const pid = normalizeHexId(port.productId);
  const interfaceNumber = extractInterfaceNumber(port);
  const deviceGroupKey = buildDeviceGroupKey(port, vid, pid);

  if (vid === QUECTEL_VENDOR_ID) {
    const moduleName = pid ? QUECTEL_PRODUCT_MAP[pid] ?? `Quectel (${pid})` : 'Quectel Module';
    const role = inferQuectelRole(pid, interfaceNumber, port.friendlyName);
    return {
      info: port,
      isQuectel: true,
      isKnownUsbUart: false,
      vendorName: 'Quectel',
      moduleName,
      interfaceNumber,
      roleHint: role.roleHint,
      roleConfidence: role.roleConfidence,
      roleLabel: role.roleLabel,
      deviceGroupKey,
    };
  }

  if (vid && USB_UART_VENDOR_MAP[vid]) {
    return {
      info: port,
      isQuectel: false,
      isKnownUsbUart: true,
      vendorName: USB_UART_VENDOR_MAP[vid],
      interfaceNumber,
      roleHint: 'uart',
      roleConfidence: 'medium',
      roleLabel: 'USB-UART',
      deviceGroupKey,
    };
  }

  return {
    info: port,
    isQuectel: false,
    isKnownUsbUart: false,
    vendorName: port.manufacturer,
    interfaceNumber,
    roleHint: 'unknown',
    roleConfidence: 'low',
    roleLabel: 'Serial',
    deviceGroupKey,
  };
}

const ROLE_PRIORITY: Record<QuectelPortRole, number> = {
  repl: 0,
  at: 1,
  modem: 2,
  diag: 3,
  uart: 4,
  unknown: 5,
};

export function classifyAndSortPorts(ports: SerialPortInfo[]): ClassifiedSerialPort[] {
  const classified = ports.map(classifySerialPort);
  classified.sort((a, b) => {
    if (a.isQuectel !== b.isQuectel) {
      return a.isQuectel ? -1 : 1;
    }
    if (a.isKnownUsbUart !== b.isKnownUsbUart) {
      return a.isKnownUsbUart ? -1 : 1;
    }
    if (a.deviceGroupKey !== b.deviceGroupKey) {
      return a.deviceGroupKey.localeCompare(b.deviceGroupKey);
    }
    const roleDiff = ROLE_PRIORITY[a.roleHint] - ROLE_PRIORITY[b.roleHint];
    if (roleDiff !== 0) {
      return roleDiff;
    }
    return a.info.path.localeCompare(b.info.path);
  });
  return classified;
}

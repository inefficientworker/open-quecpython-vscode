import { describe, expect, it } from 'vitest';
import {
  classifyAndSortPorts,
  classifySerialPort,
  createRememberedSerialPort,
  extractInterfaceNumber,
  matchesRememberedSerialPort,
} from '../../src/core/quectelUsb.js';
import { SerialPortInfo } from '../../src/core/types.js';

describe('quectelUsb', () => {
  it('detects EC800M-CN (2c7c:6002) interfaces on Linux and assigns role hints', () => {
    const ports: SerialPortInfo[] = [
      {
        path: '/dev/ttyUSB0',
        vendorId: '2c7c',
        productId: '6002',
        pnpId: 'usb-Quectel_EC800M-CN_01234567-if02-port0',
        locationId: '1-2:1.2',
        serialNumber: '01234567',
      },
      {
        path: '/dev/ttyUSB1',
        vendorId: '2c7c',
        productId: '6002',
        pnpId: 'usb-Quectel_EC800M-CN_01234567-if03-port0',
        locationId: '1-2:1.3',
        serialNumber: '01234567',
      },
      {
        path: '/dev/ttyUSB2',
        vendorId: '2c7c',
        productId: '6002',
        pnpId: 'usb-Quectel_EC800M-CN_01234567-if04-port0',
        locationId: '1-2:1.4',
        serialNumber: '01234567',
      },
      {
        path: '/dev/ttyUSB3',
        vendorId: '2c7c',
        productId: '6002',
        pnpId: 'usb-Quectel_EC800M-CN_01234567-if20-port0',
        locationId: '1-2:1.20',
        serialNumber: '01234567',
      },
    ];

    const sorted = classifyAndSortPorts(ports);
    expect(sorted.map((p) => p.info.path)).toEqual([
      '/dev/ttyUSB3',
      '/dev/ttyUSB1',
      '/dev/ttyUSB2',
      '/dev/ttyUSB0',
    ]);

    expect(sorted[0].isQuectel).toBe(true);
    expect(sorted[0].moduleName).toBe('EC800M / EC600M');
    expect(sorted[0].interfaceNumber).toBe('20');
    expect(sorted[0].roleHint).toBe('repl');
    expect(sorted[0].roleLabel).toBe('REPL?');

    expect(sorted[1].interfaceNumber).toBe('03');
    expect(sorted[1].roleHint).toBe('at');
    expect(sorted[2].interfaceNumber).toBe('04');
    expect(sorted[2].roleHint).toBe('modem');
    expect(sorted[3].interfaceNumber).toBe('02');
    expect(sorted[3].roleHint).toBe('diag');
  });

  it('extracts Windows MI_xx interface numbers and friendlyName hints', () => {
    const port: SerialPortInfo = {
      path: 'COM7',
      vendorId: '0x2C7C',
      productId: '0x0901',
      pnpId: 'USB\\VID_2C7C&PID_0901&MI_05\\6&1A2B3C&0&0005',
      friendlyName: 'Quectel USB AT Port (COM7)',
    };

    expect(extractInterfaceNumber(port)).toBe('05');
    const classified = classifySerialPort(port);
    expect(classified.isQuectel).toBe(true);
    expect(classified.moduleName).toBe('EC600U / EC200U');
    expect(classified.roleHint).toBe('at');
    expect(classified.roleConfidence).toBe('high');
  });

  it('prioritizes Quectel > USB-UART > Generic Serial', () => {
    const ports: SerialPortInfo[] = [
      { path: '/dev/ttyS0' },
      { path: '/dev/ttyUSB9', vendorId: '1a86', productId: '7523', manufacturer: 'wch.cn' },
      { path: '/dev/ttyACM0', vendorId: '10c4', productId: 'ea60' },
      {
        path: '/dev/ttyUSB3',
        vendorId: '2c7c',
        productId: '6002',
        pnpId: 'usb-Quectel-if20-port0',
      },
    ];

    const sorted = classifyAndSortPorts(ports);
    expect(sorted[0].isQuectel).toBe(true);
    expect(sorted[1].isKnownUsbUart).toBe(true);
    expect(sorted[2].isKnownUsbUart).toBe(true);
    expect(sorted[3].roleLabel).toBe('Serial');
  });

  it('matches remembered serial ports by path, vendorId, productId, and serialNumber only', () => {
    const remembered = createRememberedSerialPort({
      path: '/dev/ttyUSB3',
      vendorId: '0x2C7C',
      productId: '6002',
      serialNumber: ' 01234567 ',
      locationId: '1-2:1.20',
      pnpId: 'usb-Quectel_EC800M-CN_01234567-if20-port0',
    });

    expect(remembered).toEqual({
      path: '/dev/ttyUSB3',
      vendorId: '2c7c',
      productId: '6002',
      serialNumber: '01234567',
    });

    // Different physical USB port (locationId/pnpId changed) still matches
    expect(
      matchesRememberedSerialPort(remembered, {
        path: '/dev/ttyUSB3',
        vendorId: '2c7c',
        productId: '0x6002',
        serialNumber: '01234567',
        locationId: '2-4:1.20',
        pnpId: 'usb-different-pnp',
      }),
    ).toBe(true);

    // Different serialNumber does not match
    expect(
      matchesRememberedSerialPort(remembered, {
        path: '/dev/ttyUSB3',
        vendorId: '2c7c',
        productId: '6002',
        serialNumber: '99999999',
      }),
    ).toBe(false);

    // Different vendorId / productId does not match
    expect(
      matchesRememberedSerialPort(remembered, {
        path: '/dev/ttyUSB3',
        vendorId: '1a86',
        productId: '7523',
        serialNumber: '01234567',
      }),
    ).toBe(false);

    // Different path does not match
    expect(
      matchesRememberedSerialPort(remembered, {
        path: '/dev/ttyUSB4',
        vendorId: '2c7c',
        productId: '6002',
        serialNumber: '01234567',
      }),
    ).toBe(false);
  });
});

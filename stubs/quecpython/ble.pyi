# MIT License - Cleanroom QuecPython type stubs
"""Bluetooth Low Energy (BLE GATT Server/Client & Beacon) module for QuecPython."""

from typing import Any, Callable, List, Tuple, Union


def serverInit(cb: Callable[[Tuple[Any, ...]], Any]) -> int:
    """Initialize BLE GATT server with event callback."""
    ...


def serverRelease() -> int:
    """Release BLE GATT server resources."""
    ...


def clientInit(cb: Callable[[Tuple[Any, ...]], Any]) -> int:
    """Initialize BLE GATT client with event callback."""
    ...


def clientRelease() -> int:
    """Release BLE GATT client resources."""
    ...


def gattStart() -> int:
    """Start BLE GATT stack."""
    ...


def gattStop() -> int:
    """Stop BLE GATT stack."""
    ...


def getStatus() -> int:
    """Get BLE stack status."""
    ...


def getPublicAddr() -> Union[bytes, int]:
    """Get local BLE public MAC address."""
    ...


def setLocalName(code: int, name: str) -> int:
    """Set BLE device name."""
    ...


def setAdvParam(
    min_adv: int,
    max_adv: int,
    adv_type: int,
    addr_type: int,
    channel: int,
    filter: int,
    discov_mode: int,
    no_br_edr: int,
    enable_adv: int,
) -> int:
    """Configure BLE advertising parameters."""
    ...


def setAdvData(data: Union[bytes, bytearray]) -> int:
    """Set BLE advertising payload bytes."""
    ...


def setAdvRspData(data: Union[bytes, bytearray]) -> int:
    """Set BLE scan response payload bytes."""
    ...


def advStart() -> int:
    """Start BLE advertising."""
    ...


def advStop() -> int:
    """Stop BLE advertising."""
    ...


def addService(primary: int, server_id: int, uuid_type: int, uuid_s: int, uuid_l: bytes) -> int:
    """Add a GATT service."""
    ...


def addChara(server_id: int, chara_id: int, prop: int, uuid_type: int, uuid_s: int, uuid_l: bytes) -> int:
    """Add a GATT characteristic."""
    ...


def addCharaValue(server_id: int, chara_id: int, permission: int, uuid_type: int, uuid_s: int, uuid_l: bytes, value: bytes) -> int:
    """Set GATT characteristic value."""
    ...


def addCharaDesc(server_id: int, chara_id: int, permission: int, uuid_type: int, uuid_s: int, uuid_l: bytes, value: bytes) -> int:
    """Add GATT characteristic descriptor."""
    ...


def writeCharaDesc(connect_id: int, handle: int, data: bytes) -> int:
    """Write GATT characteristic descriptor."""
    ...


def sendNotification(connect_id: int, attr_handle: int, value: bytes) -> int:
    """Send GATT notification to connected peer."""
    ...


def sendIndication(connect_id: int, attr_handle: int, value: bytes) -> int:
    """Send GATT indication to connected peer."""
    ...


def setScanParam(scan_mode: int, interval: int, scan_window: int, filter_policy: int, addr_type: int) -> int:
    """Configure BLE scan parameters."""
    ...


def setScanFilter(act: int) -> int:
    """Enable or disable BLE duplicate scan filtering."""
    ...


def scanStart() -> int:
    """Start BLE scanning."""
    ...


def scanStop() -> int:
    """Stop BLE scanning."""
    ...


def connect(addr_type: int, addr: bytes) -> int:
    """Connect to a remote BLE peripheral."""
    ...


def cancelConnect(addr: bytes) -> int:
    """Cancel pending BLE connection attempt."""
    ...


def disconnect(connect_id: int) -> int:
    """Disconnect an active BLE link."""
    ...


def readMultiChara(connect_id: int, handles: List[int]) -> int:
    """Read multiple GATT characteristics."""
    ...


def readIbeaconCfg() -> Union[Tuple[Any, ...], int]:
    """Read iBeacon configuration."""
    ...

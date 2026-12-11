# MIT License - Cleanroom QuecPython type stubs
"""Classic Bluetooth (BR/EDR: SPP, HFP, A2DP, AVRCP) module for QuecPython."""

from typing import Any, Callable, Tuple, Union


def init(cb: Callable[[Tuple[Any, ...]], Any]) -> int:
    """Initialize Classic Bluetooth stack with event callback."""
    ...


def release() -> int:
    """Release Classic Bluetooth resources."""
    ...


def start() -> int:
    """Enable Classic Bluetooth radio."""
    ...


def stop() -> int:
    """Disable Classic Bluetooth radio."""
    ...


def getStatus() -> int:
    """Get Bluetooth power/initialization state."""
    ...


def getLocalAddr() -> Union[bytes, int]:
    """Get 6-byte local Bluetooth MAC address."""
    ...


def setLocalName(code: int, name: str) -> int:
    """Set local discoverable Bluetooth name."""
    ...


def getLocalName() -> Union[Tuple[int, str], int]:
    """Get local Bluetooth name."""
    ...


def setVisibleMode(mode: int) -> int:
    """Set Bluetooth discoverability and page-scan mode."""
    ...


def getVisibleMode() -> int:
    """Get current discoverability mode."""
    ...


def startInquiry(mode: int) -> int:
    """Start device inquiry scan."""
    ...


def cancelInquiry() -> int:
    """Cancel ongoing device inquiry."""
    ...


def startPair(addr: bytes) -> int:
    """Initiate pairing with remote device MAC address."""
    ...


def cancelPair(addr: bytes) -> int:
    """Cancel pairing with remote device."""
    ...


def removePair(addr: bytes) -> int:
    """Remove paired device bond."""
    ...


def sppConnect(addr: bytes) -> int:
    """Open SPP serial port profile connection."""
    ...


def sppDisconnect() -> int:
    """Close SPP connection."""
    ...


def sppSend(data: Union[bytes, bytearray]) -> int:
    """Send data over SPP link."""
    ...


def hfpConnect(addr: bytes) -> int:
    """Connect HFP hands-free profile."""
    ...


def hfpDisconnect(addr: bytes) -> int:
    """Disconnect HFP profile."""
    ...


def a2dpConnect(addr: bytes) -> int:
    """Connect A2DP audio sink/source profile."""
    ...


def a2dpDisconnect(addr: bytes) -> int:
    """Disconnect A2DP profile."""
    ...

# MIT License - Cleanroom QuecPython type stubs
"""CAN bus peripheral module for QuecPython."""

from typing import Any, Callable, Tuple, Union


class CAN:
    """Controller Area Network (CAN) bus interface."""

    NORMAL: int
    LOOPBACK: int
    SILENT: int

    def __init__(
        self,
        channel: int = 0,
        baudrate: int = 500000,
        mode: int = ...,
    ) -> None:
        """Initialize CAN controller."""
        ...

    def send(
        self,
        id: int,
        data: Union[bytes, bytearray],
        extframe: bool = False,
        rtr: bool = False,
    ) -> int:
        """Transmit a CAN frame."""
        ...

    def recv(self, timeout: int = -1) -> Union[Tuple[int, bool, bool, bytes], int]:
        """Receive a CAN frame as (id, extframe, rtr, data)."""
        ...

    def set_callback(self, callback: Callable[[Any], Any]) -> int:
        """Register receive interrupt callback."""
        ...

    def deinit(self) -> int:
        """Deinitialize CAN controller."""
        ...

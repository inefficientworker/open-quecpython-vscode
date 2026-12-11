# MIT License - Cleanroom QuecPython type stubs
"""Binary struct packing and unpacking for MicroPython / QuecPython."""

from typing import Any, Tuple, Union


def calcsize(fmt: str) -> int:
    """Return size in bytes of struct described by format string fmt."""
    ...


def pack(fmt: str, *v: Any) -> bytes:
    """Pack values according to format string fmt."""
    ...


def pack_into(fmt: str, buffer: bytearray, offset: int, *v: Any) -> None:
    """Pack values into pre-allocated buffer starting at offset."""
    ...


def unpack(fmt: str, data: Union[bytes, bytearray]) -> Tuple[Any, ...]:
    """Unpack values from data according to format string fmt."""
    ...


def unpack_from(fmt: str, data: Union[bytes, bytearray], offset: int = 0) -> Tuple[Any, ...]:
    """Unpack values from data starting at offset."""
    ...

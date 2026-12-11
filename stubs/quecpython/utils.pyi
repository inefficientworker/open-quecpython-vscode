# MIT License - Cleanroom QuecPython type stubs
"""CRC16/CRC32 utility module for QuecPython."""

from typing import Union


def crc16(data: Union[bytes, bytearray], poly: int = ..., init: int = ...) -> int:
    """Compute 16-bit CRC checksum."""
    ...


def crc32(data: Union[bytes, bytearray], init: int = 0) -> int:
    """Compute 32-bit CRC checksum."""
    ...

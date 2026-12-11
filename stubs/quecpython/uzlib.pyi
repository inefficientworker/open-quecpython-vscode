# MIT License - Cleanroom QuecPython type stubs
"""Zlib decompression utilities for MicroPython / QuecPython."""

from typing import Any, Optional, Union


def decompress(data: Union[bytes, bytearray], wbits: int = 0, bufsize: int = 0) -> bytes:
    """Decompress zlib/gzip/deflate compressed data."""
    ...


class DecompIO:
    """Stream wrapper for incremental decompression."""

    def __init__(self, stream: Any, wbits: int = 0) -> None: ...
    def read(self, size: int = -1) -> bytes: ...
    def readinto(self, buf: bytearray) -> Optional[int]: ...
    def readline(self) -> bytes: ...

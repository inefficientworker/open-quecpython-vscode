# MIT License - Cleanroom QuecPython type stubs
"""G.711 A-law / u-law audio codec module for QuecPython."""

from typing import Union

A_LAW: int
U_LAW: int


def read(audio_handle: object, size: int) -> bytes:
    """Read and decode G.711 audio samples."""
    ...


def write(audio_handle: object, data: Union[bytes, bytearray], mode: int = ...) -> int:
    """Encode and write G.711 audio samples."""
    ...

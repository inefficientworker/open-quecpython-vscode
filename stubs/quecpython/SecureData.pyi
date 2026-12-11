# MIT License - Cleanroom QuecPython type stubs
"""Encrypted secure storage module for QuecPython."""

from typing import Union


def Store(index: int, data_buf: Union[bytes, bytearray, str], data_len: int) -> int:
    """Store sensitive data into secure flash partition slot index (1-16)."""
    ...


def Read(index: int, data_buf: bytearray, data_len: int) -> int:
    """Read sensitive data from secure flash partition slot index."""
    ...

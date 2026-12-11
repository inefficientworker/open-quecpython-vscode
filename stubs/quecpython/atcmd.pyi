# MIT License - Cleanroom QuecPython type stubs
"""Synchronous AT command execution module for QuecPython."""

from typing import Tuple


def sendSync(
    cmd: str,
    resp: bytearray,
    include_str: str = "",
    timeout: int = 10,
) -> Tuple[int, int]:
    """Send an AT command synchronously and capture response into resp buffer."""
    ...

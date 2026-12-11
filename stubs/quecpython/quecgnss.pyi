# MIT License - Cleanroom QuecPython type stubs
"""Built-in GNSS positioning module for QuecPython."""

from typing import Union


def init() -> int:
    """Initialize internal GNSS module. Returns 0 on success, -1 on failure."""
    ...


def get_state() -> int:
    """Get GNSS state (0: disabled, 1: initializing, 2: enabled)."""
    ...


def gnssEnable(mode: int) -> int:
    """Enable (1) or disable (0) GNSS module. Returns 0 on success, -1 on failure."""
    ...


def read(size: int) -> Union[tuple[int, str], int]:
    """Read up to size bytes of NMEA data. Returns (length, data_str) or -1 on failure."""
    ...

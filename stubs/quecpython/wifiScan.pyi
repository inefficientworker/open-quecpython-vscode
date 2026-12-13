# MIT License - Cleanroom QuecPython type stubs
"""Passive Wi-Fi AP scanning module for QuecPython."""

from typing import Any, Callable, List, Tuple, Union


def support() -> bool:
    """Return True if Wi-Fi scanning is supported on this module."""
    ...


def control(option: int) -> int:
    """Enable (1) or disable (0) Wi-Fi scan hardware."""
    ...


def start() -> Union[Tuple[int, List[Tuple[str, int]]], int]:
    """Perform synchronous Wi-Fi scan. Returns (count, [(mac, rssi), ...]) or -1."""
    ...


def asyncStart() -> int:
    """Trigger an asynchronous Wi-Fi scan."""
    ...


def getState() -> bool:
    """Get current Wi-Fi scan state."""
    ...


def setCallback(usrFun: Callable[[Tuple[int, List[Tuple[str, int]]]], Any]) -> int:
    """Register callback for asynchronous Wi-Fi scan completion."""
    ...


def getConfig() -> Union[Tuple[int, int, int, int, int], int]:
    """Get Wi-Fi scan configuration parameters."""
    ...


def setConfig(
    timeout: int,
    round: int,
    max_nums: int,
    scan_time: int,
    priority: int,
) -> int:
    """Set Wi-Fi scan configuration parameters."""
    ...


def getCfgParam() -> Union[Tuple[int, int, int, int, int], int]:
    """Get stored Wi-Fi scan parameter tuple."""
    ...


def setCfgParam(
    timeout: int,
    round: int,
    max_nums: int,
    scan_time: int,
    priority: int = ...,
) -> int:
    """Configure Wi-Fi scan parameters."""
    ...

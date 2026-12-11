# MIT License - Cleanroom QuecPython type stubs
"""OS software timer module for QuecPython."""

from typing import Any, Callable


def start(
    initialTime: int,
    cyclicalEn: int,
    callback: Callable[[Any], Any],
) -> int:
    """Start OS timer with period in milliseconds (cyclicalEn: 0=one-shot, 1=periodic)."""
    ...


def stop() -> int:
    """Stop the OS timer."""
    ...


def delete_timer() -> int:
    """Delete and release the OS timer."""
    ...

# MIT License - Cleanroom QuecPython type stubs
"""Garbage collector control module for MicroPython / QuecPython."""

from typing import overload


def enable() -> None:
    """Enable automatic garbage collection."""
    ...


def disable() -> None:
    """Disable automatic garbage collection."""
    ...


def collect() -> None:
    """Run a garbage collection cycle."""
    ...


def mem_alloc() -> int:
    """Return number of bytes of heap RAM currently allocated."""
    ...


def mem_free() -> int:
    """Return number of bytes of available heap RAM."""
    ...


def isenabled() -> bool:
    """Return True if automatic garbage collection is enabled."""
    ...


@overload
def threshold() -> int:
    """Query the additional GC allocation threshold."""
    ...
@overload
def threshold(amount: int) -> None:
    """Set the additional GC allocation threshold."""
    ...

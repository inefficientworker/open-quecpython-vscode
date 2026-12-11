# MIT License - Cleanroom QuecPython type stubs
"""MicroPython runtime internals and optimization primitives for QuecPython."""

from typing import Any, Callable, TypeVar

_T = TypeVar("_T")


def const(expr: _T) -> _T:
    """Declare a compile-time constant expression."""
    ...


def opt_level(level: int = ...) -> int:
    """Get or set bytecode compiler optimization level."""
    ...


def heap_lock() -> int:
    """Lock the heap to prevent dynamic memory allocation."""
    ...


def heap_unlock() -> int:
    """Unlock the heap."""
    ...


def kbd_intr(chr: int) -> None:
    """Set the character code that triggers KeyboardInterrupt (default 3 = Ctrl-C)."""
    ...


def schedule(func: Callable[[Any], Any], arg: Any) -> None:
    """Schedule func(arg) to run safely from the VM main loop."""
    ...

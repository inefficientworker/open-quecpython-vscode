# MIT License - Cleanroom QuecPython type stubs
"""Multithreading primitives for QuecPython."""

from typing import Any, Callable, Optional, Tuple


class LockType:
    """Mutual exclusion lock."""

    def acquire(self, waitflag: int = 1, timeout: int = -1) -> bool:
        """Acquire the lock, optionally waiting up to timeout."""
        ...

    def release(self) -> None:
        """Release the lock."""
        ...

    def locked(self) -> bool:
        """Return True if the lock is currently acquired."""
        ...


def start_new_thread(
    function: Callable[..., Any],
    args: Tuple[Any, ...],
    kwargs: Optional[dict[str, Any]] = None,
) -> int:
    """Start a new thread and return its identifier."""
    ...


def allocate_lock() -> LockType:
    """Allocate and return a new LockType object."""
    ...


def get_ident() -> int:
    """Return the identifier of the current thread."""
    ...


def stack_size(size: Optional[int] = None) -> int:
    """Get or set the stack size (in bytes) for newly created threads."""
    ...


def exit() -> None:
    """Terminate the current thread."""
    ...

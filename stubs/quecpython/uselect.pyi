# MIT License - Cleanroom QuecPython type stubs
"""I/O event multiplexing (poll, select) for MicroPython / QuecPython."""

from typing import Any, Iterable, List, Optional, Tuple

POLLIN: int
POLLOUT: int
POLLERR: int
POLLHUP: int


class Poll:
    """Event poller instance."""

    def register(self, obj: Any, eventmask: int = ...) -> None: ...
    def unregister(self, obj: Any) -> None: ...
    def modify(self, obj: Any, eventmask: int) -> None: ...
    def poll(self, timeout: int = -1) -> List[Tuple[Any, int]]: ...
    def ipoll(self, timeout: int = -1, flags: int = 0) -> Iterable[Tuple[Any, int]]: ...


def poll() -> Poll:
    """Create and return a Poll instance."""
    ...


def select(
    rlist: Iterable[Any],
    wlist: Iterable[Any],
    xlist: Iterable[Any],
    timeout: Optional[float] = None,
) -> Tuple[List[Any], List[Any], List[Any]]:
    """Wait until one or more streams are ready for I/O."""
    ...

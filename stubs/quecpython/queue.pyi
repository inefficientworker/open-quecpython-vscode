# MIT License - Cleanroom QuecPython type stubs
"""Thread-safe FIFO queue module for QuecPython."""

from typing import Any


class Queue:
    """Thread-safe FIFO queue."""

    def __init__(self, maxsize: int = 100) -> None:
        """Create a queue with optional max capacity."""
        ...

    def put(self, item: Any = None) -> bool:
        """Put an item into the queue. Returns True on success."""
        ...

    def get(self) -> Any:
        """Remove and return an item from the queue, blocking if empty."""
        ...

    def size(self) -> int:
        """Return the current number of items in the queue."""
        ...

    def empty(self) -> bool:
        """Return True if the queue is empty."""
        ...

    def clear(self) -> None:
        """Remove all items from the queue."""
        ...

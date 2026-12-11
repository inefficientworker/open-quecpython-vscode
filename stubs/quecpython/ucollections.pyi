# MIT License - Cleanroom QuecPython type stubs
"""Container datatypes (deque, namedtuple) for MicroPython / QuecPython."""

from typing import Any, Iterable, Iterator, Optional, Sequence, Tuple, Type, Union


class deque:
    """Double-ended queue with fixed maximum length."""

    def __init__(self, iterable: Tuple[Any, ...], maxlen: int, flags: int = 0) -> None:
        """Initialize a bounded deque."""
        ...

    def append(self, x: Any) -> None:
        """Append x to the right side of the deque."""
        ...

    def popleft(self) -> Any:
        """Remove and return an element from the left side."""
        ...

    def __len__(self) -> int: ...
    def __iter__(self) -> Iterator[Any]: ...


def namedtuple(name: str, fields: Union[str, Sequence[str]]) -> Type[Tuple[Any, ...]]:
    """Create a new tuple subclass with named fields."""
    ...

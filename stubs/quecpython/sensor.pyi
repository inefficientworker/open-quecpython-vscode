# MIT License - Cleanroom QuecPython type stubs
"""Built-in and external sensor drivers module for QuecPython."""

from typing import Any, Tuple


class GNSS:
    """Integrated sensor GNSS interface."""

    def __init__(self, *args: Any, **kwargs: Any) -> None: ...
    def read(self, size: int = ...) -> Any: ...
    def getLocation(self) -> Tuple[Any, ...]: ...

# MIT License - Cleanroom QuecPython type stubs
"""Regular expressions module for MicroPython / QuecPython."""

from typing import Any, List, Optional, Tuple, Union

_StrOrBytes = Union[str, bytes]


class Match:
    """Regular expression match result."""

    def group(self, index: int = 0) -> Any: ...
    def groups(self) -> Tuple[Any, ...]: ...
    def start(self, index: int = 0) -> int: ...
    def end(self, index: int = 0) -> int: ...
    def span(self, index: int = 0) -> Tuple[int, int]: ...


class Pattern:
    """Compiled regular expression pattern."""

    def match(self, string: _StrOrBytes) -> Optional[Match]: ...
    def search(self, string: _StrOrBytes) -> Optional[Match]: ...
    def split(self, string: _StrOrBytes, max_split: int = -1) -> List[Any]: ...
    def sub(self, replace: _StrOrBytes, string: _StrOrBytes, count: int = 0) -> Any: ...


def compile(regex_str: _StrOrBytes, flags: int = 0) -> Pattern:
    """Compile a regular expression pattern."""
    ...


def match(regex_str: _StrOrBytes, string: _StrOrBytes) -> Optional[Match]:
    """Match pattern at the start of string."""
    ...


def search(regex_str: _StrOrBytes, string: _StrOrBytes) -> Optional[Match]:
    """Search for pattern anywhere in string."""
    ...

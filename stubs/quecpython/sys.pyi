# MIT License - Cleanroom QuecPython type stubs
"""System-specific parameters and functions for MicroPython / QuecPython."""

from typing import Any, Dict, List, NoReturn, TextIO, Tuple

argv: List[str]
byteorder: str
implementation: Tuple[str, Tuple[int, int, int]]
maxsize: int
modules: Dict[str, Any]
path: List[str]
platform: str
stdin: TextIO
stdout: TextIO
stderr: TextIO
version: str
version_info: Tuple[int, int, int]


def exit(retval: Any = 0) -> NoReturn:
    """Terminate the current program with optional exit code."""
    ...


def print_exception(exc: BaseException, file: Any = ...) -> None:
    """Print an exception with its traceback to a stream."""
    ...

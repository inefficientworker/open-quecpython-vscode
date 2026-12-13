# MIT License - Cleanroom QuecPython type stubs
"""Filesystem convenience helpers for QuecPython."""

from typing import Any, Optional


class FileNotFoundError(OSError):
    """Raised when a file or directory does not exist."""


def path_exists(path: str) -> bool:
    """Return True if path exists."""
    ...


def mkdirs(path: str) -> None:
    """Recursively create directories."""
    ...


def rmdirs(path: str) -> None:
    """Recursively remove a directory tree."""
    ...


def path_dirname(path: str) -> str:
    """Return the parent directory portion of path."""
    ...


def path_getsize(path: str) -> int:
    """Return size of file in bytes."""
    ...


def touch(path: str, data: Optional[Any] = None) -> int:
    """Create a file or update its contents (e.g. JSON data)."""
    ...


def file_copy(dst: str, src: str) -> bool:
    """Copy file contents from src to dst."""
    ...


def read_json(path: str) -> Any:
    """Read and parse JSON content from file."""
    ...


def write_json(path: str, data: Any) -> None:
    """Serialize data as JSON and write to file."""
    ...

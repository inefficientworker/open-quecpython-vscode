# MIT License - Cleanroom QuecPython type stubs
"""Operating system and filesystem interface for QuecPython."""

from typing import Iterator, List, Optional, Tuple, Union


def listdir(dir: Optional[str] = None) -> List[str]:
    """List names of entries in directory."""
    ...


def ilistdir(dir: Optional[str] = None) -> Iterator[Union[Tuple[str, int, int], Tuple[str, int, int, int]]]:
    """Return an iterator of (name, type, inode[, size]) tuples for directory entries."""
    ...


def mkdir(path: str) -> None:
    """Create a new directory."""
    ...


def rmdir(path: str) -> None:
    """Remove an empty directory."""
    ...


def remove(path: str) -> None:
    """Delete a file."""
    ...


def rename(old_path: str, new_path: str) -> None:
    """Rename a file or directory."""
    ...


def stat(path: str) -> Tuple[int, int, int, int, int, int, int, int, int, int]:
    """Get file or directory status tuple."""
    ...


def statvfs(path: str) -> Tuple[int, int, int, int, int, int, int, int, int, int]:
    """Get filesystem status tuple."""
    ...


def getcwd() -> str:
    """Return current working directory path."""
    ...


def chdir(path: str) -> None:
    """Change current working directory."""
    ...


def uname() -> Tuple[str, str, str, str, str]:
    """Return system information tuple (sysname, nodename, release, version, machine)."""
    ...

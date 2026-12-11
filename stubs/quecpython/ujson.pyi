# MIT License - Cleanroom QuecPython type stubs
"""JSON serialization and deserialization module for QuecPython."""

from typing import IO, Any, Optional


def dumps(obj: Any, separators: Optional[tuple[str, str]] = None) -> str:
    """Serialize obj to a JSON formatted string."""
    ...


def loads(s: str) -> Any:
    """Deserialize a JSON string to a Python object."""
    ...


def dump(obj: Any, stream: IO[str], separators: Optional[tuple[str, str]] = None) -> None:
    """Serialize obj as JSON into a writable stream."""
    ...


def load(stream: IO[str]) -> Any:
    """Deserialize JSON from a readable stream into a Python object."""
    ...

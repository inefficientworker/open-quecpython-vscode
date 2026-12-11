# MIT License - Cleanroom QuecPython type stubs
"""Logging module for QuecPython."""

from typing import Any, Optional

DEBUG: int
INFO: int
WARNING: int
ERROR: int
CRITICAL: int


class Logger:
    """Named logger instance."""

    def __init__(self, name: str) -> None:
        """Create a logger with the specified name."""
        ...

    def setLevel(self, level: int) -> None:
        """Set the minimum logging severity threshold."""
        ...

    def debug(self, msg: Any, *args: Any) -> None:
        """Log a message at DEBUG level."""
        ...

    def info(self, msg: Any, *args: Any) -> None:
        """Log a message at INFO level."""
        ...

    def warning(self, msg: Any, *args: Any) -> None:
        """Log a message at WARNING level."""
        ...

    def error(self, msg: Any, *args: Any) -> None:
        """Log a message at ERROR level."""
        ...

    def critical(self, msg: Any, *args: Any) -> None:
        """Log a message at CRITICAL level."""
        ...


def basicConfig(level: int = ...) -> None:
    """Configure root logging severity level."""
    ...


def getLogger(name: Optional[str] = None) -> Logger:
    """Retrieve or create a Logger instance."""
    ...

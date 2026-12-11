# MIT License - Cleanroom QuecPython type stubs
"""Shallow and deep copy operations for QuecPython."""

from typing import Any, Dict, Optional, TypeVar

_T = TypeVar("_T")


class Error(Exception):
    """Exception raised for module specific errors."""


error = Error


def copy(x: _T) -> _T:
    """Return a shallow copy of x."""
    ...


def deepcopy(x: _T, memo: Optional[Dict[int, Any]] = None) -> _T:
    """Return a deep copy of x."""
    ...

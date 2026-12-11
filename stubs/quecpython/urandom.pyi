# MIT License - Cleanroom QuecPython type stubs
"""Pseudo-random number generator for MicroPython / QuecPython."""

from typing import Optional, Sequence, TypeVar

_T = TypeVar("_T")


def getrandbits(n: int) -> int:
    """Return an integer with n random bits."""
    ...


def randint(a: int, b: int) -> int:
    """Return random integer N such that a <= N <= b."""
    ...


def randrange(start: int, stop: Optional[int] = None, step: int = 1) -> int:
    """Return a randomly selected element from range(start, stop, step)."""
    ...


def random() -> float:
    """Return random floating point number in [0.0, 1.0)."""
    ...


def uniform(a: float, b: float) -> float:
    """Return random floating point number N between a and b."""
    ...


def choice(seq: Sequence[_T]) -> _T:
    """Return a random element from non-empty sequence seq."""
    ...


def seed(n: Optional[int] = None) -> None:
    """Initialize the random number generator."""
    ...

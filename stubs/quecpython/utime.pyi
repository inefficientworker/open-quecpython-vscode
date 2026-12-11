# MIT License - Cleanroom QuecPython type stubs
"""Timekeeping and delay utilities for QuecPython."""

from typing import Optional, Tuple


def sleep(seconds: float) -> None:
    """Sleep for the given number of seconds."""
    ...


def sleep_ms(ms: int) -> None:
    """Delay for the given number of milliseconds."""
    ...


def sleep_us(us: int) -> None:
    """Delay for the given number of microseconds."""
    ...


def ticks_ms() -> int:
    """Return an increasing millisecond counter."""
    ...


def ticks_us() -> int:
    """Return an increasing microsecond counter."""
    ...


def ticks_cpu() -> int:
    """Return high-resolution CPU ticks counter."""
    ...


def ticks_diff(ticks1: int, ticks2: int) -> int:
    """Measure signed difference ticks1 - ticks2 handling counter wrap."""
    ...


def ticks_add(ticks: int, delta: int) -> int:
    """Offset ticks value by delta handling counter wrap."""
    ...


def time() -> int:
    """Return current epoch timestamp in seconds."""
    ...


def localtime(secs: Optional[int] = None) -> Tuple[int, int, int, int, int, int, int, int]:
    """Convert epoch seconds to (year, month, mday, hour, minute, second, weekday, yearday)."""
    ...


def localtime_ex(secs: Optional[int] = None) -> Tuple[int, int, int, int, int, int, int, int]:
    """Convert epoch seconds to local time tuple using extended timezone offset."""
    ...


def mktime(t: Tuple[int, int, int, int, int, int, int, int]) -> int:
    """Convert local time 8-tuple to epoch seconds."""
    ...


def mktime_ex(t: Tuple[int, int, int, int, int, int, int, int]) -> int:
    """Convert local time 8-tuple to epoch seconds using extended timezone offset."""
    ...


def setTimeZone(offset: int) -> int:
    """Set system timezone offset in hours (-12 to 12)."""
    ...


def getTimeZone() -> int:
    """Get system timezone offset in hours."""
    ...


def setTimeZoneEx(offset: int) -> int:
    """Set system timezone offset in 15-minute increments."""
    ...


def getTimeZoneEx() -> int:
    """Get system timezone offset in 15-minute increments."""
    ...

# MIT License - Cleanroom QuecPython type stubs
"""Capacitive and resistive touch panel drivers for QuecPython."""

from typing import Any, Callable, Tuple


class _TouchPanelBase:
    """Base touch panel controller interface."""

    def __init__(self, *args: Any, **kwargs: Any) -> None: ...
    def set_callback(self, callback: Callable[[Tuple[int, int, int]], Any]) -> int: ...
    def read_xy(self) -> Tuple[int, int]: ...


class cst816(_TouchPanelBase):
    """CST816 capacitive touch controller."""


class ft6x36(_TouchPanelBase):
    """FT6x36 capacitive touch controller."""


class gt9xx(_TouchPanelBase):
    """GT9xx capacitive touch controller."""


class xpt2046(_TouchPanelBase):
    """XPT2046 resistive touch controller."""

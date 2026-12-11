# MIT License - Cleanroom QuecPython type stubs
"""LVGL embedded GUI bindings module for QuecPython."""

from typing import Any


def init() -> None:
    """Initialize LVGL core."""
    ...


def task_handler() -> int:
    """Run LVGL periodic task handler."""
    ...


def scr_act() -> Any:
    """Return the active screen object."""
    ...


def scr_load(scr: Any) -> None:
    """Load a screen object."""
    ...


def scr_load_anim(scr: Any, anim_type: int, time: int, delay: int, auto_del: bool) -> None:
    """Load a screen with transition animation."""
    ...


def tick_inc(tick_period: int) -> None:
    """Inform LVGL of elapsed milliseconds."""
    ...


def tick_get() -> int:
    """Get LVGL millisecond tick count."""
    ...


def __getattr__(name: str) -> Any:
    """Fallback for LVGL C widget/enum/style symbols."""
    ...

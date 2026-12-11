# MIT License - Cleanroom QuecPython type stubs
"""Publish/subscribe message bus module for QuecPython."""

from typing import Any, Callable, Dict, List, Union


def subscribe(topic: str, cb: Callable[[str, Any], Any]) -> bool:
    """Subscribe a callback function to a topic."""
    ...


def unsubscribe(topic: str, cb: Callable[[str, Any], Any] = ...) -> bool:
    """Unsubscribe a callback (or all callbacks) from a topic."""
    ...


def publish(topic: str, msg: Any = None, sync: bool = False) -> bool:
    """Publish a message to a topic."""
    ...


def publish_async(topic: str, msg: Any = None) -> bool:
    """Publish a message asynchronously to subscribers."""
    ...


def publish_sync(topic: str, msg: Any = None) -> bool:
    """Publish a message synchronously to subscribers."""
    ...


def sub_table(topic: str = "") -> Union[Dict[str, List[Callable[..., Any]]], List[Callable[..., Any]]]:
    """Inspect current topic subscriptions."""
    ...

# MIT License - Cleanroom QuecPython type stubs
"""Event-driven message manager module for QuecPython."""

from typing import Any, Callable, Optional


class Event:
    """Named event with registered handlers."""

    name: str

    def __init__(self, name: str) -> None:
        """Create a named event."""
        ...

    def add_handler(self, handler: Callable[..., Any]) -> None:
        """Register an event handler callback."""
        ...

    def add_handler_via(self, handler: Callable[..., Any]) -> None:
        """Register an event handler via decorator."""
        ...

    def remove_handler(self, handler: Callable[..., Any]) -> None:
        """Remove a registered handler."""
        ...

    def fire(self, *args: Any, **kwargs: Any) -> None:
        """Synchronously invoke all handlers."""
        ...

    def post(self, *args: Any, **kwargs: Any) -> None:
        """Post event invocation asynchronously."""
        ...


class EventManager:
    """Background event loop manager."""

    def __init__(self) -> None:
        """Create an EventManager instance."""
        ...

    def register_event(self, event: Event) -> None:
        """Register an Event with this manager."""
        ...

    def remove_event(self, event: Event) -> None:
        """Remove an Event from this manager."""
        ...

    def start(self) -> None:
        """Start processing queued events."""
        ...

    def stop(self) -> None:
        """Stop the event manager."""
        ...

    def send(self, event_name: str, *args: Any, **kwargs: Any) -> None:
        """Dispatch an event by name."""
        ...

    def post_msg(self, event_name: str, msg: Any = None) -> None:
        """Post a message to a named event."""
        ...

    def status(self) -> int:
        """Get manager running state."""
        ...

    def wait(self, timeout: Optional[int] = None) -> None:
        """Wait for event queue processing."""
        ...

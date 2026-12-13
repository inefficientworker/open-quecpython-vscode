# MIT License - Cleanroom QuecPython type stubs
"""WebSocket client module for QuecPython."""

from typing import Any, Optional, Union


class NoDataException(Exception):
    """Raised when no WebSocket frame data is available."""


class ConnectionClosed(Exception):
    """Raised when the WebSocket connection has been closed."""


class Websocket:
    """Base WebSocket frame connection."""

    def send(self, buf: Union[str, bytes]) -> int:
        """Send text or binary WebSocket message."""
        ...

    def recv(self) -> Optional[Union[str, bytes]]:
        """Receive a WebSocket message."""
        ...

    def settimeout(self, timeout: Optional[float]) -> None:
        """Set socket receive timeout in seconds."""
        ...

    def close(self, code: int = ..., reason: str = ...) -> None:
        """Close the WebSocket connection."""
        ...


class WebsocketClient(Websocket):
    """WebSocket client connection instance."""


class Client:
    """WebSocket client factory."""

    @staticmethod
    def connect(
        uri: str,
        headers: Optional[dict[str, str]] = None,
        debug: bool = False,
        **kwargs: Any,
    ) -> WebsocketClient:
        """Connect to a ws:// or wss:// endpoint and return a WebsocketClient."""
        ...

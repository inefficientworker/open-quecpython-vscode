# MIT License - Cleanroom QuecPython type stubs
"""Simple MQTT client implementation for QuecPython."""

from typing import Any, Callable, Optional, Union


class MQTTException(Exception):
    """Exception raised by MQTT operations."""


class MQTTClient:
    """Lightweight MQTT 3.1.1 client."""

    CONNECTEXCE: int
    CONNECTSUCCESS: int
    ARECONNECT: int
    SEVCLOSE: int
    DELAY: int
    DEBUG: bool

    def __init__(
        self,
        client_id: Union[str, bytes],
        server: str,
        port: int = 0,
        user: Optional[Union[str, bytes]] = None,
        password: Optional[Union[str, bytes]] = None,
        keepalive: int = 0,
        ssl: bool = False,
        ssl_params: Optional[dict[str, Any]] = None,
        reconn: bool = True,
        version: int = 4,
    ) -> None:
        """Initialize an MQTT client instance."""
        ...

    def set_callback(self, f: Callable[[bytes, bytes], Any]) -> None:
        """Register callback invoked on incoming subscribed messages (topic, msg)."""
        ...

    def set_last_will(
        self,
        topic: Union[str, bytes],
        msg: Union[str, bytes],
        retain: bool = False,
        qos: int = 0,
    ) -> None:
        """Configure Last Will and Testament (LWT) message before connecting."""
        ...

    def connect(self, clean_session: bool = True) -> bool:
        """Connect to the MQTT broker."""
        ...

    def disconnect(self) -> None:
        """Disconnect cleanly from the MQTT broker."""
        ...

    def close(self) -> int:
        """Close underlying MQTT socket connection."""
        ...

    def ping(self) -> None:
        """Send an MQTT PINGREQ packet."""
        ...

    def publish(
        self,
        topic: Union[str, bytes],
        msg: Union[str, bytes],
        retain: bool = False,
        qos: int = 0,
    ) -> None:
        """Publish a message to an MQTT topic."""
        ...

    def subscribe(self, topic: Union[str, bytes], qos: int = 0) -> None:
        """Subscribe to an MQTT topic filter."""
        ...

    def unsubscribe(self, topic: Union[str, bytes]) -> None:
        """Unsubscribe from an MQTT topic filter."""
        ...

    def wait_msg(self) -> Optional[Any]:
        """Block waiting for a single incoming MQTT packet and dispatch callbacks."""
        ...

    def check_msg(self) -> Optional[Any]:
        """Check non-blockingly for a pending MQTT packet."""
        ...

    def get_mqttsta(self) -> int:
        """Get current MQTT connection status (-1: error, 0: connected, 1: connecting, 2: disconnected)."""
        ...

    def error_register_cb(self, func: Callable[[str], Any]) -> None:
        """Register error/reconnect state callback."""
        ...

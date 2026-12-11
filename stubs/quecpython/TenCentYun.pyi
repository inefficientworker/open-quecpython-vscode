# MIT License - Cleanroom QuecPython type stubs
"""Tencent Cloud IoT Explorer MQTT client module for QuecPython."""

from typing import Any, Callable, Optional


class TXyun:
    """Tencent Cloud IoT Explorer MQTT client."""

    def __init__(
        self,
        ProductID: str,
        DeviceName: str,
        DeviceSecret: Optional[str] = None,
        ProductSecret: Optional[str] = None,
    ) -> None:
        """Initialize Tencent Cloud IoT device credentials."""
        ...

    def setMqtt(
        self,
        clean_session: bool = True,
        keepAlive: int = 240,
        reconn: bool = True,
    ) -> int:
        """Configure MQTT session parameters."""
        ...

    def setCallback(self, callFun: Callable[[bytes, bytes], Any]) -> None:
        """Register callback invoked when subscribed messages arrive."""
        ...

    def error_register_cb(self, func: Callable[[str], Any]) -> None:
        """Register error notification callback."""
        ...

    def subscribe(self, topic: str, qos: int = 0) -> int:
        """Subscribe to a Tencent Cloud IoT topic."""
        ...

    def publish(self, topic: str, msg: str, qos: int = 0) -> int:
        """Publish message payload to a Tencent Cloud IoT topic."""
        ...

    def start(self) -> None:
        """Start background MQTT message loop."""
        ...

    def disconnect(self) -> None:
        """Disconnect from Tencent Cloud IoT."""
        ...

    def close(self) -> None:
        """Close the MQTT client connection."""
        ...

    def getTXyunsta(self) -> int:
        """Get current Tencent Cloud connection state."""
        ...

# MIT License - Cleanroom QuecPython type stubs
"""Alibaba Cloud IoT Platform MQTT client module for QuecPython."""

from typing import Any, Callable, Optional


class aLiYun:
    """Alibaba Cloud IoT MQTT client."""

    def __init__(
        self,
        productKey: str,
        productSecret: Optional[str],
        DeviceName: str,
        DeviceSecret: Optional[str],
        server: str = ...,
        ssl: bool = False,
        ssl_params: Optional[dict[str, Any]] = None,
    ) -> None:
        """Initialize Alibaba Cloud IoT connection credentials."""
        ...

    def setMqtt(
        self,
        clientID: Optional[str] = None,
        clean_session: bool = True,
        keepAlive: int = 300,
        reconn: bool = True,
    ) -> int:
        """Configure MQTT session parameters."""
        ...

    def setCallback(self, callFun: Callable[[bytes, bytes], Any]) -> None:
        """Register callback invoked when subscribed messages arrive."""
        ...

    def error_register_cb(self, func: Callable[[str], Any]) -> None:
        """Register error/disconnect notification callback."""
        ...

    def subscribe(self, topic: str, qos: int = 0) -> int:
        """Subscribe to an Alibaba Cloud IoT topic."""
        ...

    def publish(self, topic: str, msg: str, qos: int = 0) -> int:
        """Publish message payload to an Alibaba Cloud IoT topic."""
        ...

    def start(self) -> None:
        """Start background MQTT message processing thread."""
        ...

    def disconnect(self) -> None:
        """Disconnect from Alibaba Cloud IoT."""
        ...

    def close(self) -> None:
        """Close the MQTT client connection."""
        ...

    def getAliyunSta(self) -> int:
        """Get current Alibaba Cloud connection state."""
        ...

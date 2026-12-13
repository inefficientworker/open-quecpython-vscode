# MIT License - Cleanroom QuecPython type stubs
"""Wi-Fi positioning geolocation module for QuecPython."""

from typing import Tuple, Union


class wifilocator:
    """Wi-Fi MAC-based geolocation client."""

    def __init__(self, token: str = ...) -> None:
        """Initialize wifilocator with service token."""
        ...

    def getwifilocator(self) -> Union[Tuple[float, float, int], int]:
        """Query location using scanned Wi-Fi APs. Returns (longitude, latitude, accuracy) or -1."""
        ...

# MIT License - Cleanroom QuecPython type stubs
"""Cellular base-station (LBS) geolocation module for QuecPython."""

from typing import Tuple, Union


def getLocation(
    serverAddr: str,
    port: int,
    token: str,
    timeout: int,
    profileIdx: int = ...,
) -> Union[Tuple[float, float, int], int]:
    """Query cellular LBS coordinates. Returns (longitude, latitude, accuracy) or -1 on failure."""
    ...


def startLocation(
    serverAddr: str,
    port: int,
    token: str,
    timeout: int,
    profileIdx: int,
    callback: object = ...,
) -> int:
    """Asynchronously query cellular LBS coordinates."""
    ...

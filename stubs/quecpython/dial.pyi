# MIT License - Cleanroom QuecPython type stubs
"""Cellular dial-up / multi-PDP data call module for QuecPython."""

from typing import Any, Callable, Tuple, Union


def start(
    profileIdx: int,
    ipType: int,
    apnName: str,
    username: str,
    password: str,
    authType: int,
) -> int:
    """Start a data call for the specified PDP profile."""
    ...


def stop(profileIdx: int, ipType: int) -> int:
    """Stop an active data call."""
    ...


def getInfo(profileIdx: int, ipType: int) -> Union[Tuple[Any, ...], int]:
    """Get data call connection status and IP address info."""
    ...


def getPDPContext(profileIdx: int) -> Union[Tuple[int, str, str, str, int], int]:
    """Get stored PDP context parameters."""
    ...


def setPDPContext(
    profileIdx: int,
    ipType: int,
    apn: str,
    username: str,
    password: str,
    authType: int,
) -> int:
    """Configure PDP context parameters."""
    ...


def setCallback(usrFun: Callable[[Tuple[int, int, int]], Any]) -> int:
    """Register callback for data call state notifications."""
    ...


def setAutoConnect(profileIdx: int, enable: int) -> int:
    """Enable or disable automatic reconnect on boot/drop."""
    ...


def setAsynMode(mode: int) -> int:
    """Configure synchronous (0) or asynchronous (1) dial mode."""
    ...


def getApn(simId: int, profileIdx: int) -> Union[str, int]:
    """Get APN string for SIM and profile index."""
    ...


def getSiminfo(simId: int) -> Union[Tuple[Any, ...], int]:
    """Get SIM information associated with dial profile."""
    ...


def getAddressinfo(profileIdx: int) -> Union[Tuple[Any, ...], int]:
    """Get IP/DNS address info for profileIdx."""
    ...


def getTraffic(profileIdx: int) -> Union[Tuple[int, int], int]:
    """Get uplink and downlink byte counters."""
    ...


def getSpeed(profileIdx: int) -> Union[Tuple[int, int], int]:
    """Get current uplink and downlink throughput."""
    ...


def getRange() -> Tuple[int, int]:
    """Get supported PDP profile index range."""
    ...


def getPdpRange() -> Tuple[int, int]:
    """Get supported PDP context range."""
    ...


def useAttachApn(enable: int) -> int:
    """Configure whether to use network-attached APN."""
    ...

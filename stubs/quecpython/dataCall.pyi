# MIT License - Cleanroom QuecPython type stubs
"""Cellular data call (PDP context) management module for QuecPython."""

from typing import Any, Callable, Tuple, Union, overload


@overload
def start(profileIdx: int) -> int:
    """Activate a preconfigured PDP context data call. Returns 0 on success, -1 on failure."""
    ...


@overload
def start(
    profileIdx: int,
    ipType: int,
    apnName: str,
    username: str,
    password: str,
    authType: int,
    flag: int = 0,
) -> int:
    """Configure and activate a PDP context data call. Returns 0 on success, -1 on failure."""
    ...


def getInfo(profileIdx: int, ipType: int) -> Union[Tuple[Any, ...], int]:
    """Get active data call status and IP info for profileIdx, or -1 on failure."""
    ...


def setPDPContext(
    profileIdx: int,
    ipType: int,
    apn: str,
    username: str,
    password: str,
    authType: int,
) -> int:
    """Configure PDP context parameters without activating. Returns 0 on success, -1 on failure."""
    ...


def getPDPContext(profileIdx: int) -> Union[Tuple[int, str, str, str, int], int]:
    """Get stored PDP context parameters for profileIdx, or -1 on failure."""
    ...


def setCallback(usrFun: Callable[[Tuple[int, int, int]], Any]) -> int:
    """Register callback for data call state changes."""
    ...


def activate(profileIdx: int) -> int:
    """Activate a configured PDP context. Returns 0 on success, -1 on failure."""
    ...


def deactivate(profileIdx: int) -> int:
    """Deactivate an active PDP context. Returns 0 on success, -1 on failure."""
    ...

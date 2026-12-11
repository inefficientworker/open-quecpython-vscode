# MIT License - Cleanroom QuecPython type stubs
"""ICMP ping diagnostic module for QuecPython."""

from typing import Optional, Tuple


class Ping:
    """ICMP echo ping helper."""

    def __init__(self, host: str, count: int = 4, timeout: int = 5000, size: int = 64) -> None:
        """Create a Ping session."""
        ...

    def ping(self) -> Tuple[int, int]:
        """Execute ping and return (transmitted, received)."""
        ...

    def close(self) -> None:
        """Close underlying raw socket."""
        ...


def ping(
    host: str,
    count: int = 4,
    timeout: int = 5000,
    interval: int = 10,
    quiet: bool = False,
    size: int = 64,
    profile_id: Optional[int] = None,
) -> Tuple[int, int]:
    """Send IPv4 ICMP echo requests to host. Returns (transmitted, received)."""
    ...


def ping6(
    host: str,
    count: int = 4,
    timeout: int = 5000,
    interval: int = 10,
    quiet: bool = False,
    size: int = 64,
    profile_id: Optional[int] = None,
) -> Tuple[int, int]:
    """Send IPv6 ICMPv6 echo requests to host. Returns (transmitted, received)."""
    ...

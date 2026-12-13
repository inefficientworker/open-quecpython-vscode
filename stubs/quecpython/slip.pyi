# MIT License - Cleanroom QuecPython type stubs
"""SLIP (Serial Line Internet Protocol) network interface module for QuecPython."""

from typing import List, Tuple, overload

SLIP_INNER: int
SLIP_OUTER: int


@overload
def construct(uart_no: int, mode: int = ..., baudrate: int = 115200) -> int:
    """Construct a SLIP network interface over UART."""
    ...


@overload
def construct(
    uart_no: int,
    mode: int,
    ip: str,
    baudrate: int = 115200,
    databits: int = 8,
    parity: int = 0,
    stopbits: int = 1,
    flowctl: int = 0,
) -> int:
    """Construct a SLIP network interface over UART with explicit IP and UART parameters."""
    ...


def destroy() -> int:
    """Destroy the SLIP network interface."""
    ...


def config(ip: str, netmask: str, gw: str) -> int:
    """Configure SLIP interface IPv4 address parameters."""
    ...


def ipconfig() -> List[Tuple[str, ...]]:
    """Query current SLIP network interface IP configuration."""
    ...


def set_default_netif(ip: str) -> int:
    """Set SLIP interface as default route."""
    ...


def set_dns(dns1: str, dns2: str = "") -> int:
    """Configure DNS servers for SLIP interface."""
    ...


def router_add(ip: str, netmask: str) -> int:
    """Add static IPv4 route through SLIP interface."""
    ...


def router_delete(ip: str, netmask: str) -> int:
    """Remove static IPv4 route from SLIP interface."""
    ...

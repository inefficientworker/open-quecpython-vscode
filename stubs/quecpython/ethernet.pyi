# MIT License - Cleanroom QuecPython type stubs
"""Ethernet NIC driver module (W5500) for QuecPython."""

from typing import List, Tuple, Union, overload


class W5500:
    """W5500 SPI Ethernet network interface controller."""

    def __init__(
        self,
        mac: bytes,
        ip: str = "",
        subnet: str = "",
        gateway: str = "",
        spi_port: int = -1,
        spi_cs_pin: int = -1,
        extint_pin: int = -1,
        reset_pin: int = -1,
        work_mode: int = 0,
    ) -> None:
        """Initialize W5500 Ethernet controller."""
        ...

    @overload
    def set_addr(self, ip: str, subnet: str, gateway: str) -> int:
        """Configure static IPv4 (ip, subnet, gateway)."""
        ...

    @overload
    def set_addr(self, addr: Tuple[str, str, str]) -> int:
        """Configure static IPv4 from an (ip, subnet, gateway) tuple."""
        ...

    def set_dns(self, dns1: str, dns2: str) -> int:
        """Configure primary and secondary DNS servers."""
        ...

    def dhcp(self) -> int:
        """Obtain IP configuration via DHCP."""
        ...

    def ipconfig(self) -> List[Union[Tuple[str, str], Tuple[int, str, str, str, str, str]]]:
        """Return MAC and IPv4 configuration details."""
        ...

    def set_up(self) -> int:
        """Enable the Ethernet interface."""
        ...

    def set_down(self) -> int:
        """Disable the Ethernet interface."""
        ...

    def set_default_NIC(self, ip: str) -> int:
        """Set W5500 as the default network interface."""
        ...

    def set_default_network_card(self, ip: str) -> int:
        """Set default network card by IP."""
        ...

    def status(self) -> int:
        """Return link/interface status."""
        ...

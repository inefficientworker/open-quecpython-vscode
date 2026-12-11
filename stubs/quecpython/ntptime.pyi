# MIT License - Cleanroom QuecPython type stubs
"""Network Time Protocol (NTP) synchronization module for QuecPython."""

host: str


def sethost(ntp_host: str) -> int:
    """Set NTP server hostname."""
    ...


def ntp_sethost(ntp_host: str) -> int:
    """Set NTP server hostname."""
    ...


def settime(timezone: int = 0) -> int:
    """Synchronize RTC with NTP server. Returns 0 on success, -1 on failure."""
    ...

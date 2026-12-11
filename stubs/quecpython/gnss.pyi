# MIT License - Cleanroom QuecPython type stubs
"""External UART GNSS NMEA parser module for QuecPython."""

from typing import Any, Tuple


class GnssGetData:
    """NMEA GNSS receiver reader and parser over UART."""

    def __init__(
        self,
        uartn: int,
        buadrate: int,
        databits: int,
        parity: int,
        stopbits: int,
        flowctl: int,
    ) -> None:
        """Initialize external GNSS receiver on specified UART port."""
        ...

    def read_gnss_data(self, max_retry: int = 1, debug: int = 0) -> int:
        """Read and parse NMEA sentences from GNSS UART."""
        ...

    def read(self) -> int:
        """Read GNSS data (alias for read_gnss_data)."""
        ...

    def write(self, data: Any) -> int:
        """Send command bytes to GNSS receiver over UART."""
        ...

    def checkDataValidity(self) -> int:
        """Check whether parsed GNSS fix data is valid (1: valid, 0: invalid)."""
        ...

    def isFix(self) -> int:
        """Return 1 if GNSS has a valid position fix, else 0."""
        ...

    def getOriginalData(self) -> str:
        """Get raw NMEA sentence data."""
        ...

    def getUtcTime(self) -> str:
        """Get UTC timestamp string from GNSS."""
        ...

    def getLocationMode(self) -> int:
        """Get GNSS positioning mode."""
        ...

    def getUsedSateCnt(self) -> int:
        """Get number of satellites used in fix."""
        ...

    def getViewedSateCnt(self) -> int:
        """Get number of satellites in view."""
        ...

    def getLocation(self) -> Tuple[float, str, float, str]:
        """Get location tuple (longitude, lon_dir, latitude, lat_dir)."""
        ...

    def getGeodeticHeight(self) -> float:
        """Get altitude above mean sea level in meters."""
        ...

    def getSpeed(self) -> float:
        """Get ground speed in km/h."""
        ...

    def getCourse(self) -> float:
        """Get heading course in degrees."""
        ...


GNSS = GnssGetData

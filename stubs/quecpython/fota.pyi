# MIT License - Cleanroom QuecPython type stubs
"""Firmware Over-The-Air (FOTA) upgrade module for QuecPython."""

from typing import Any, Callable, Optional, Union


class fota:
    """FOTA firmware upgrade handler."""

    def __init__(self, reset_disable: int = 0) -> None:
        """Initialize FOTA context."""
        ...

    def httpDownload(
        self,
        url1: Optional[str] = None,
        url2: Optional[str] = None,
        callback: Optional[Callable[[int, int], Any]] = None,
        ssl_params: Optional[dict[str, Any]] = None,
    ) -> int:
        """Download firmware package over HTTP/HTTPS."""
        ...

    def write(self, bytesData: Union[bytes, bytearray], file_size: int) -> int:
        """Write firmware chunk into FOTA partition."""
        ...

    def flush(self) -> int:
        """Flush buffered firmware data to flash."""
        ...

    def verify(self) -> int:
        """Verify downloaded firmware integrity and trigger update."""
        ...

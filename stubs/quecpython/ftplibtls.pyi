# MIT License - Cleanroom QuecPython type stubs
"""FTP over TLS (FTPS) client module for QuecPython."""

from typing import Any, Optional

from .ftplib import FTP


class FTP_TLS(FTP):
    """FTP client with TLS security."""

    def __init__(
        self,
        host: str = "",
        user: str = "",
        passwd: str = "",
        acct: str = "",
        keyfile: Optional[str] = None,
        certfile: Optional[str] = None,
        context: Any = None,
        timeout: Optional[float] = None,
    ) -> None:
        """Create an FTPS client instance."""
        ...

    def auth(self) -> str:
        """Set up a secure control connection using TLS."""
        ...

    def prot_p(self) -> str:
        """Set up secure data connection."""
        ...

    def prot_c(self) -> str:
        """Set up clear text data connection."""
        ...

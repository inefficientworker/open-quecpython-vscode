# MIT License - Cleanroom QuecPython type stubs
"""FTP client module for QuecPython."""

from typing import Any, Callable, List, Optional, Union


class FTP:
    """File Transfer Protocol (FTP) client."""

    def __init__(self, host: str = "", user: str = "", passwd: str = "", acct: str = "", timeout: Optional[float] = None) -> None:
        """Create an FTP client instance, optionally connecting immediately."""
        ...

    def connect(self, host: str = "", port: int = 21, timeout: Optional[float] = None) -> str:
        """Connect to FTP server."""
        ...

    def login(self, user: str = "", passwd: str = "", acct: str = "") -> str:
        """Log in to FTP server."""
        ...

    def cwd(self, pathname: str) -> str:
        """Change working directory on server."""
        ...

    def pwd(self) -> str:
        """Return current remote working directory."""
        ...

    def nlst(self, *args: str) -> List[str]:
        """Return a list of file names in remote directory."""
        ...

    def dir(self, *args: str) -> None:
        """List remote directory contents."""
        ...

    def size(self, filename: str) -> Optional[int]:
        """Request size of remote file in bytes."""
        ...

    def retrbinary(self, cmd: str, callback: Callable[[bytes], Any], blocksize: int = 8192, rest: Optional[int] = None) -> str:
        """Retrieve file in binary transfer mode."""
        ...

    def storbinary(self, cmd: str, fp: Any, blocksize: int = 8192, callback: Optional[Callable[[bytes], Any]] = None, rest: Optional[int] = None) -> str:
        """Store file in binary transfer mode."""
        ...

    def delete(self, filename: str) -> str:
        """Delete a remote file."""
        ...

    def mkd(self, pathname: str) -> str:
        """Create a remote directory."""
        ...

    def rmd(self, pathname: str) -> str:
        """Remove a remote directory."""
        ...

    def rename(self, fromname: str, toname: str) -> str:
        """Rename a remote file."""
        ...

    def quit(self) -> str:
        """Send QUIT command and close connection."""
        ...

    def close(self) -> None:
        """Close the FTP connection unilaterally."""
        ...

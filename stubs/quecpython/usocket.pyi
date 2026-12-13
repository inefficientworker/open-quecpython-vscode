# MIT License - Cleanroom QuecPython type stubs
"""BSD-style network socket module for QuecPython."""

from typing import Any, List, Optional, Tuple, Union, overload

AF_INET: int
AF_INET6: int
SOCK_STREAM: int
SOCK_DGRAM: int
SOCK_RAW: int
IPPROTO_TCP: int
IPPROTO_UDP: int
SOL_SOCKET: int
SO_REUSEADDR: int


class socket:
    """Network socket endpoint."""

    def __init__(
        self,
        af: int = ...,
        type: int = ...,
        proto: int = ...,
    ) -> None:
        """Create a new socket."""
        ...

    def bind(self, address: Tuple[str, int]) -> None:
        """Bind socket to local (host, port) address."""
        ...

    def listen(self, backlog: int = 5) -> None:
        """Listen for incoming connections."""
        ...

    def accept(self) -> Tuple["socket", Tuple[str, int]]:
        """Accept an incoming connection, returning (conn, addr)."""
        ...

    def connect(self, address: Tuple[str, int]) -> None:
        """Connect to a remote (host, port) address."""
        ...

    def send(self, bytes_data: Union[bytes, bytearray, str]) -> int:
        """Send data over connected socket. Returns bytes sent."""
        ...

    def sendall(self, bytes_data: Union[bytes, bytearray, str]) -> None:
        """Send all data over connected socket."""
        ...

    def recv(self, bufsize: int) -> bytes:
        """Receive up to bufsize bytes from socket."""
        ...

    def sendto(self, bytes_data: Union[bytes, bytearray, str], address: Tuple[str, int]) -> int:
        """Send datagram to target address."""
        ...

    def recvfrom(self, bufsize: int) -> Tuple[bytes, Tuple[str, int]]:
        """Receive datagram and sender address."""
        ...

    @overload
    def read(self) -> bytes:
        """Read all available bytes from socket stream."""
        ...

    @overload
    def read(self, size: int) -> bytes:
        """Read up to size bytes from socket stream."""
        ...

    @overload
    def readinto(self, buf: bytearray) -> Optional[int]:
        """Read bytes into buf from socket stream."""
        ...

    @overload
    def readinto(self, buf: bytearray, nbytes: int) -> Optional[int]:
        """Read up to nbytes bytes into buf from socket stream."""
        ...

    def readline(self) -> bytes:
        """Read a line from socket stream."""
        ...

    def write(self, buf: Union[bytes, bytearray, str]) -> int:
        """Write buffer to socket stream."""
        ...

    def setsockopt(self, level: int, optname: int, value: Union[int, bytes]) -> None:
        """Set socket option."""
        ...

    def settimeout(self, value: Optional[float]) -> None:
        """Set blocking timeout in seconds (None for blocking, 0 for non-blocking)."""
        ...

    def setblocking(self, flag: bool) -> None:
        """Set blocking or non-blocking mode."""
        ...

    def close(self) -> None:
        """Close the socket."""
        ...


def getaddrinfo(
    host: str,
    port: Union[int, str],
    af: int = 0,
    type: int = 0,
    proto: int = 0,
    flags: int = 0,
) -> List[Tuple[int, int, int, str, Tuple[str, int]]]:
    """Resolve host/port into socket address 5-tuples."""
    ...

# MIT License - Cleanroom QuecPython type stubs
"""Keyed-Hashing for Message Authentication (HMAC) for QuecPython."""

from typing import Any, Optional, Union


class HMAC:
    """RFC 2104 HMAC object."""

    digest_size: int

    def __init__(
        self,
        key: Union[bytes, bytearray],
        msg: Optional[Union[bytes, bytearray]] = None,
        digestmod: Any = None,
    ) -> None: ...

    def update(self, msg: Union[bytes, bytearray]) -> None: ...
    def digest(self) -> bytes: ...
    def hexdigest(self) -> str: ...
    def copy(self) -> "HMAC": ...


def new(
    key: Union[bytes, bytearray],
    msg: Optional[Union[bytes, bytearray]] = None,
    digestmod: Any = None,
) -> HMAC:
    """Create a new HMAC hashing object."""
    ...

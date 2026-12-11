# MIT License - Cleanroom QuecPython type stubs
"""Cryptographic hash algorithms (MD5, SHA-1, SHA-256) for QuecPython."""

from typing import Optional, Union


class _Hash:
    """Incremental hash object."""

    def update(self, data: Union[bytes, bytearray]) -> None:
        """Update hash state with additional bytes."""
        ...

    def digest(self) -> bytes:
        """Return binary digest."""
        ...


class md5(_Hash):
    """MD5 hash object."""

    def __init__(self, data: Optional[Union[bytes, bytearray]] = None) -> None: ...


class sha1(_Hash):
    """SHA-1 hash object."""

    def __init__(self, data: Optional[Union[bytes, bytearray]] = None) -> None: ...


class sha256(_Hash):
    """SHA-256 hash object."""

    def __init__(self, data: Optional[Union[bytes, bytearray]] = None) -> None: ...

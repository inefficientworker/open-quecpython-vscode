# MIT License - Cleanroom QuecPython type stubs
"""AES symmetric cryptography module for MicroPython / QuecPython."""

from typing import Optional, Union

MODE_ECB: int
MODE_CBC: int
MODE_CTR: int
MODE_GCM: int
MODE_WRAP: int


class aes:
    """AES cipher context."""

    def __init__(
        self,
        key: Union[bytes, bytearray],
        mode: int,
        IV: Optional[Union[bytes, bytearray]] = None,
    ) -> None:
        """Initialize AES cipher with key, mode, and optional IV."""
        ...

    def encrypt(
        self,
        in_buf: Union[bytes, bytearray],
        out_buf: Optional[bytearray] = None,
    ) -> bytes:
        """Encrypt input block(s)."""
        ...

    def decrypt(
        self,
        in_buf: Union[bytes, bytearray],
        out_buf: Optional[bytearray] = None,
    ) -> bytes:
        """Decrypt input block(s)."""
        ...

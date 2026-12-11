# MIT License - Cleanroom QuecPython type stubs
"""Binary/ASCII conversions (hex, Base64, LRC) for QuecPython."""

from typing import Optional, Union


def hexlify(data: Union[bytes, bytearray], sep: Optional[Union[bytes, str]] = None) -> bytes:
    """Convert binary data to hexadecimal representation."""
    ...


def unhexlify(data: Union[bytes, str]) -> bytes:
    """Convert hexadecimal data to binary bytes."""
    ...


def a2b_base64(data: Union[bytes, str]) -> bytes:
    """Decode Base64-encoded data into binary bytes."""
    ...


def b2a_base64(data: Union[bytes, bytearray], newline: bool = True) -> bytes:
    """Encode binary data in Base64 format."""
    ...


def lrc(data: Union[bytes, bytearray], length: int = ...) -> int:
    """Compute Longitudinal Redundancy Check (LRC) checksum."""
    ...

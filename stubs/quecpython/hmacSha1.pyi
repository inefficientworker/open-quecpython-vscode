# MIT License - Cleanroom QuecPython type stubs
"""HMAC-SHA1 utility module for QuecPython."""

from typing import Union


def hmac_sha1(key: Union[bytes, bytearray], msg: Union[bytes, bytearray]) -> bytes:
    """Compute HMAC-SHA1 digest for msg using key."""
    ...

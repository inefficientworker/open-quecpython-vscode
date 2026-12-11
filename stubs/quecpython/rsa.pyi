# MIT License - Cleanroom QuecPython type stubs
"""RSA public-key cryptography module for QuecPython."""

from typing import Tuple, Union


def get_pubkey(pem: Union[str, bytes]) -> Tuple[bytes, bytes]:
    """Extract RSA public key components."""
    ...


def encrypt(data: Union[bytes, bytearray], key: Union[str, bytes]) -> bytes:
    """Encrypt data with an RSA public key."""
    ...


def decrypt(data: Union[bytes, bytearray], key: Union[str, bytes]) -> bytes:
    """Decrypt data with an RSA private key."""
    ...


def sign(data: Union[bytes, bytearray], key: Union[str, bytes], hash_algo: str = "SHA-256") -> bytes:
    """Sign data with an RSA private key."""
    ...


def verify(data: Union[bytes, bytearray], signature: Union[bytes, bytearray], key: Union[str, bytes], hash_algo: str = "SHA-256") -> bool:
    """Verify an RSA signature."""
    ...

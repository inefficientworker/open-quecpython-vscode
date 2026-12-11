# MIT License - Cleanroom QuecPython type stubs
"""CRC32 file hash calculation module for QuecPython."""

READ_BLOCK_SIZE: int


def crc32(data: bytes, value: int = 0) -> int:
    """Compute CRC32 checksum of bytes."""
    ...


def calc(file_name: str) -> str:
    """Compute hex CRC32 checksum string for file at file_name."""
    ...

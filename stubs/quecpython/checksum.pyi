# MIT License - Cleanroom QuecPython type stubs
"""File checksum verification module for QuecPython."""

from typing import List, Optional


def check(file_name: Optional[str] = None) -> bool:
    """Verify checksums for protected user files."""
    ...


def update(file_name: str) -> int:
    """Update checksum entry for file_name."""
    ...


def retrieve(file_name: str) -> Optional[str]:
    """Retrieve stored checksum string for file_name."""
    ...


def bak_update(file_name: str) -> int:
    """Update backup checksum entry."""
    ...


def usr_update(file_name: str) -> int:
    """Update user partition checksum entry."""
    ...


def bulk_update(file_list: List[str]) -> int:
    """Update checksums for multiple files."""
    ...

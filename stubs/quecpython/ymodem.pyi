# MIT License - Cleanroom QuecPython type stubs
"""YMODEM serial file transfer protocol module for QuecPython."""

from typing import Any, List, Optional


class Modem:
    """YMODEM file transfer protocol implementation."""

    def __init__(self, getc: Any, putc: Any, mode: str = "ymodem", pad: bytes = b"\x1a") -> None: ...
    def send(self, paths: List[str], retry: int = 10, timeout: int = 10) -> bool: ...
    def recv(self, basedir: str, retry: int = 10, timeout: int = 10) -> int: ...


def enter_ymodem(uart_no: Optional[int] = None) -> None:
    """Start YMODEM receive session."""
    ...


def send_file(file_list: List[str], uart_no: Optional[int] = None) -> bool:
    """Send files using YMODEM over UART."""
    ...

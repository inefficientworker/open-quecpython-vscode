# MIT License - Cleanroom QuecPython type stubs
"""Foreign C data structure access for MicroPython / QuecPython."""

from typing import Any, Dict, Union

LITTLE_ENDIAN: int
BIG_ENDIAN: int
NATIVE: int

INT8: int
UINT8: int
INT16: int
UINT16: int
INT32: int
UINT32: int
INT64: int
UINT64: int
INT: int
UINT: int
SHORT: int
USHORT: int
LONG: int
ULONG: int
LONGLONG: int
ULONGLONG: int
FLOAT32: int
FLOAT64: int
PTR: int
ARRAY: int
VOID: int

BF_POS: int
BF_LEN: int
BFINT8: int
BFUINT8: int
BFINT16: int
BFUINT16: int
BFINT32: int
BFUINT32: int


class struct:
    """C-style structure wrapper over memory buffer."""

    def __init__(
        self,
        addr: int,
        descriptor: Dict[str, Any],
        layout_type: int = ...,
    ) -> None: ...

    def __getattr__(self, name: str) -> Any: ...
    def __setattr__(self, name: str, value: Any) -> None: ...


def sizeof(struct_or_desc: Any, layout_type: int = ...) -> int:
    """Return size in bytes of a uctypes structure or descriptor."""
    ...


def addressof(obj: Any) -> int:
    """Return memory address of buffer object."""
    ...


def bytes_at(addr: int, size: int) -> bytes:
    """Capture memory region as bytes."""
    ...


def bytearray_at(addr: int, size: int) -> bytearray:
    """Capture memory region as bytearray."""
    ...

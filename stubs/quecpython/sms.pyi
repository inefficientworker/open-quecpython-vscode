# MIT License - Cleanroom QuecPython type stubs
"""Short Message Service (SMS) module for QuecPython."""

from typing import Any, Callable, Tuple, Union


def sendTextMsg(phoneNumber: str, msg: str, codeMode: str = "GSM") -> int:
    """Send a text SMS message. Returns 0 on success, -1 on failure."""
    ...


def sendPduMsg(phoneNumber: str, msg: str, codeMode: str = "UCS2") -> int:
    """Send a PDU-encoded SMS message. Returns 0 on success, -1 on failure."""
    ...


def deleteMsg(index: int, delmode: int = 0) -> int:
    """Delete SMS message at index or by delmode. Returns 0 on success, -1 on failure."""
    ...


def getMsgNums() -> int:
    """Get total number of stored SMS messages, or -1 on failure."""
    ...


def searchTextMsg(index: int) -> Union[Tuple[str, str, int], int]:
    """Read decoded text SMS at index. Returns (phoneNumber, msg, length) or -1."""
    ...


def searchPduMsg(index: int) -> Union[str, int]:
    """Read raw PDU SMS hex string at index, or -1 on failure."""
    ...


def getPduLength(pduMsg: str) -> int:
    """Calculate PDU payload length."""
    ...


def decodePdu(pduMsg: str, pduLen: int) -> Union[Tuple[str, str, str, int], int]:
    """Decode PDU hex string into (phoneNumber, msg, time, length) or -1."""
    ...


def getCenterAddr() -> Union[str, int]:
    """Get SMS service center address (SMSC), or -1 on failure."""
    ...


def setCenterAddr(addr: str) -> int:
    """Set SMS service center address (SMSC). Returns 0 on success, -1 on failure."""
    ...


def getSaveLoc() -> Union[Tuple[str, str, str], int]:
    """Get SMS storage location tuple (mem1, mem2, mem3), or -1 on failure."""
    ...


def setSaveLoc(mem1: str, mem2: str, mem3: str) -> int:
    """Set SMS storage location. Returns 0 on success, -1 on failure."""
    ...


def getMsgStatus(index: int) -> int:
    """Get status of SMS at index, or -1 on failure."""
    ...


def setCallback(usrFun: Callable[[Tuple[int, int, str]], Any]) -> int:
    """Register callback for incoming SMS events."""
    ...

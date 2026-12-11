# MIT License - Cleanroom QuecPython type stubs
"""Cellular voice call (VoLTE / CS) and DTMF module for QuecPython."""

from typing import Any, Callable, Tuple


def callStart(phonenum: str) -> int:
    """Initiate an outgoing voice call to phonenum."""
    ...


def callAnswer() -> int:
    """Answer an incoming voice call."""
    ...


def callEnd() -> int:
    """Hang up the active voice call."""
    ...


def setAutoAnswer(seconds: int) -> int:
    """Configure automatic call answer delay in seconds (0 disables)."""
    ...


def setCallback(usrFun: Callable[[Tuple[Any, ...]], Any]) -> int:
    """Register callback for voice call state events."""
    ...


def startDtmf(dtmf: str, duration: int = 100) -> int:
    """Send DTMF tone sequence during an active call."""
    ...


def getFwStatus() -> int:
    """Get call forwarding status."""
    ...


def setFw(mode: int, reason: int, phonenum: str) -> int:
    """Configure call forwarding."""
    ...


def setAutoRecord(enable: int, record_type: int = 0, format: int = 0, cb: Callable[..., Any] = ...) -> int:
    """Configure automatic voice call recording."""
    ...

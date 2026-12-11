# MIT License - Cleanroom QuecPython type stubs
"""SIM card management module for QuecPython."""

from typing import Union


def getImsi() -> Union[str, int]:
    """Get SIM card IMSI string, or -1 on failure."""
    ...


def getIccid() -> Union[str, int]:
    """Get SIM card ICCID string, or -1 on failure."""
    ...


def getPhoneNumber() -> Union[str, int]:
    """Get SIM MSISDN phone number string, or -1 on failure."""
    ...


def getStatus() -> int:
    """Get SIM card status code (0-21), or -1 on failure."""
    ...


def verifyPin(pin: str) -> int:
    """Verify SIM PIN code. Returns 0 on success, -1 on failure."""
    ...


def enablePin(pin: str) -> int:
    """Enable SIM PIN lock with current PIN. Returns 0 on success, -1 on failure."""
    ...


def disablePin(pin: str) -> int:
    """Disable SIM PIN lock with current PIN. Returns 0 on success, -1 on failure."""
    ...

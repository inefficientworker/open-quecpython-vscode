# MIT License - Cleanroom QuecPython type stubs
"""Modem device information module for QuecPython."""

from typing import Union


def getDevImei() -> Union[str, int]:
    """Get the device IMEI string, or -1 on failure."""
    ...


def getDevModel() -> Union[str, int]:
    """Get the device model name string, or -1 on failure."""
    ...


def getDevSN() -> Union[str, int]:
    """Get the device serial number string, or -1 on failure."""
    ...


def getDevFwVersion() -> Union[str, int]:
    """Get the firmware version string, or -1 on failure."""
    ...


def getDevProductId() -> Union[str, int]:
    """Get the device product ID string, or -1 on failure."""
    ...

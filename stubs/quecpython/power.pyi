# MIT License - Cleanroom QuecPython type stubs
"""Power management module (Qualcomm BG-series compatibility) for QuecPython."""


def powerDown() -> None:
    """Power off the module."""
    ...


def powerRestart() -> None:
    """Restart the module."""
    ...


def getVbatt() -> int:
    """Read battery voltage in millivolts."""
    ...


def powerOnReason() -> int:
    """Get last power-on reason code."""
    ...


def powerDownReason() -> int:
    """Get last power-down reason code."""
    ...

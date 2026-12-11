# MIT License - Cleanroom QuecPython type stubs
"""Miscellaneous hardware utilities (Power, ADC, PWM, USB) for QuecPython."""

from typing import Any, Callable


class Power:
    """Device power management and reboot/shutdown control."""

    @staticmethod
    def powerDown() -> None:
        """Power off the module."""
        ...

    @staticmethod
    def powerRestart() -> None:
        """Restart the module."""
        ...

    @staticmethod
    def getVbatt() -> int:
        """Read battery supply voltage in millivolts."""
        ...

    @staticmethod
    def powerOnReason() -> int:
        """Get reason code for last power-on event."""
        ...

    @staticmethod
    def powerDownReason() -> int:
        """Get reason code for last power-down event."""
        ...


class ADC:
    """Analog-to-Digital Converter interface."""

    ADC0: int
    ADC1: int
    ADC2: int
    ADC3: int

    def __init__(self) -> None:
        """Create an ADC instance."""
        ...

    def open(self) -> int:
        """Open ADC channels."""
        ...

    def read(self, ADCn: int) -> int:
        """Read voltage in mV from channel ADCn."""
        ...

    def close(self) -> int:
        """Close ADC channels."""
        ...


class PWM:
    """Pulse Width Modulation interface."""

    PWM0: int
    PWM1: int
    PWM2: int
    PWM3: int

    ABOVE_10US: int
    ABOVE_MS: int
    ABOVE_1US: int
    ABOVE_BELOW_1US: int

    def __init__(
        self,
        PWMn: int,
        cycle_range: int,
        high_time: int,
        cycle_time: int,
    ) -> None:
        """Initialize PWM output channel."""
        ...

    def open(self, high_time: int = ..., cycle_time: int = ...) -> int:
        """Enable PWM output."""
        ...

    def close(self) -> int:
        """Disable PWM output."""
        ...


class USB:
    """USB connection detection and status."""

    def __init__(self) -> None:
        """Create a USB monitor instance."""
        ...

    def getStatus(self) -> int:
        """Return USB connection state (0: disconnected, 1: connected)."""
        ...

    def setCallback(self, callback: Callable[[int], Any]) -> int:
        """Register callback invoked when USB connection status changes."""
        ...

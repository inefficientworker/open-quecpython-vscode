# MIT License - Cleanroom QuecPython type stubs
"""Hardware peripheral control module for QuecPython (Pin, UART, I2C, SPI, ADC, PWM, Timer, ExtInt, WDT, RTC, LCD)."""

from typing import Any, Callable, List, Optional, Tuple, Union, overload


class Pin:
    """GPIO pin control."""

    GPIO0: int
    GPIO1: int
    GPIO2: int
    GPIO3: int
    GPIO4: int
    GPIO5: int
    GPIO6: int
    GPIO7: int
    GPIO8: int
    GPIO9: int
    GPIO10: int
    GPIO11: int
    GPIO12: int
    GPIO13: int
    GPIO14: int
    GPIO15: int
    GPIO16: int
    GPIO17: int
    GPIO18: int
    GPIO19: int
    GPIO20: int
    GPIO21: int
    GPIO22: int
    GPIO23: int
    GPIO24: int
    GPIO25: int
    GPIO26: int
    GPIO27: int
    GPIO28: int
    GPIO29: int
    GPIO30: int
    GPIO31: int
    GPIO32: int
    GPIO33: int
    GPIO34: int
    GPIO35: int
    GPIO36: int
    GPIO37: int
    GPIO38: int
    GPIO39: int

    IN: int
    OUT: int
    PULL_DISABLE: int
    PULL_PU: int
    PULL_PD: int

    def __init__(
        self,
        GPIOn: int,
        direction: int,
        pullMode: int = ...,
        level: int = ...,
    ) -> None:
        """Initialize a GPIO pin."""
        ...

    def read(self) -> int:
        """Read current pin level (0 or 1)."""
        ...

    def write(self, value: int) -> int:
        """Set pin output level (0 or 1). Returns 0 on success, -1 on failure."""
        ...

    def set_dir(self, direction: int) -> int:
        """Set pin direction (Pin.IN or Pin.OUT)."""
        ...

    def get_dir(self) -> int:
        """Get current pin direction."""
        ...


class UART:
    """Universal Asynchronous Receiver/Transmitter interface."""

    UART0: int
    UART1: int
    UART2: int
    UART3: int
    UART4: int

    def __init__(
        self,
        no: int,
        baudrate: int = 115200,
        databits: int = 8,
        parity: int = 0,
        stopbits: int = 1,
        flowctl: int = 0,
    ) -> None:
        """Initialize UART port with communication parameters."""
        ...

    def any(self) -> int:
        """Return number of bytes available to read."""
        ...

    @overload
    def read(self) -> bytes:
        """Read all available bytes from UART."""
        ...

    @overload
    def read(self, nbytes: int) -> bytes:
        """Read up to nbytes bytes from UART."""
        ...

    def write(self, data: Union[bytes, bytearray, str]) -> int:
        """Write data to UART. Returns number of bytes written."""
        ...

    def close(self) -> int:
        """Close UART port."""
        ...

    def set_callback(self, callback: Callable[[Tuple[int, int, int]], Any]) -> int:
        """Register receive event callback receiving (para, uart_port, len)."""
        ...

    def control_485(self, GPIOn: int, direction: int) -> int:
        """Configure RS-485 direction control GPIO."""
        ...


class I2C:
    """Inter-Integrated Circuit (I2C) bus interface."""

    I2C0: int
    I2C1: int
    I2C2: int
    I2C3: int
    STANDARD_MODE: int
    FAST_MODE: int

    def __init__(self, I2Cn: int, mode: int) -> None:
        """Initialize an I2C bus controller."""
        ...

    def read(
        self,
        slaveaddress: int,
        addr: Union[bytes, bytearray],
        addr_len: int,
        r_data: bytearray,
        datalen: int,
        delay: int,
    ) -> int:
        """Read data from an I2C slave device."""
        ...

    def write(
        self,
        slaveaddress: int,
        addr: Union[bytes, bytearray],
        addr_len: int,
        data: Union[bytes, bytearray],
        datalen: int,
    ) -> int:
        """Write data to an I2C slave device."""
        ...


class SPI:
    """Serial Peripheral Interface (SPI) bus."""

    SPI0: int
    SPI1: int
    SPI2: int

    def __init__(self, port: int, mode: int, clk: int) -> None:
        """Initialize an SPI port with clock mode and frequency."""
        ...

    def read(self, recv_data: bytearray, datalen: int) -> int:
        """Read datalen bytes into recv_data."""
        ...

    def write(self, data: Union[bytes, bytearray], datalen: int) -> int:
        """Write datalen bytes from data."""
        ...

    def write_read(
        self,
        r_data: bytearray,
        data: Union[bytes, bytearray],
        datalen: int,
    ) -> int:
        """Simultaneously write and read datalen bytes."""
        ...


class ADC:
    """Analog-to-Digital Converter interface."""

    ADC0: int
    ADC1: int
    ADC2: int
    ADC3: int

    def __init__(self) -> None:
        """Create an ADC manager instance."""
        ...

    def open(self) -> int:
        """Open ADC channels."""
        ...

    def read(self, ADCn: int) -> int:
        """Read voltage in mV from the specified ADC channel."""
        ...

    def close(self) -> int:
        """Close ADC channels."""
        ...


class PWM:
    """Pulse Width Modulation output."""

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
        """Initialize PWM channel."""
        ...

    def open(self, high_time: int = ..., cycle_time: int = ...) -> int:
        """Enable PWM output."""
        ...

    def close(self) -> int:
        """Disable PWM output."""
        ...


class Timer:
    """Hardware/OS software timer."""

    Timer0: int
    Timer1: int
    Timer2: int
    Timer3: int
    ONE_SHOT: int
    PERIODIC: int

    def __init__(self, Timern: int) -> None:
        """Create a Timer instance."""
        ...

    def start(
        self,
        period: int,
        mode: int,
        callback: Callable[[Any], Any],
    ) -> int:
        """Start timer with period in milliseconds."""
        ...

    def stop(self) -> int:
        """Stop the timer."""
        ...

    def delete_timer(self) -> int:
        """Release timer resources."""
        ...


class ExtInt:
    """External GPIO interrupt controller."""

    IRQ_RISING: int
    IRQ_FALLING: int
    IRQ_RISING_FALLING: int
    PULL_DISABLE: int
    PULL_PU: int
    PULL_PD: int

    def __init__(
        self,
        GPIOn: int,
        int_mode: int,
        pull_mode: int,
        callback: Callable[[Tuple[int, int]], Any],
        filter_time: int = ...,
    ) -> None:
        """Initialize external interrupt on GPIOn."""
        ...

    def enable(self) -> int:
        """Enable external interrupt."""
        ...

    def disable(self) -> int:
        """Disable external interrupt."""
        ...

    def read_count(self, is_reset: int = 0) -> list[int]:
        """Read rising and falling edge counts."""
        ...


class WDT:
    """Hardware watchdog timer."""

    def __init__(self, period: int) -> None:
        """Initialize watchdog timer with timeout in seconds."""
        ...

    def feed(self) -> int:
        """Reset the watchdog timer counter."""
        ...

    def stop(self) -> int:
        """Stop the watchdog timer."""
        ...


class RTC:
    """Real-Time Clock interface."""

    def __init__(self) -> None:
        """Create an RTC instance."""
        ...

    @overload
    def datetime(self) -> Tuple[int, int, int, int, int, int, int, int]:
        """Get current RTC time as (year, month, day, week, hour, minute, second, microsecond)."""
        ...

    @overload
    def datetime(
        self,
        date_time: Union[Tuple[int, int, int, int, int, int, int, int], List[int]],
    ) -> int:
        """Set RTC time from an 8-element sequence."""
        ...

    def set_alarm(
        self,
        date_time: Tuple[int, int, int, int, int, int, int, int],
    ) -> int:
        """Set RTC alarm time."""
        ...

    def enable_alarm(self, on_off: int) -> int:
        """Enable (1) or disable (0) the RTC alarm."""
        ...

    def register_callback(self, callback: Callable[[Any], Any]) -> int:
        """Register RTC alarm callback."""
        ...


class LCD:
    """SPI/MIPI LCD display controller."""

    def __init__(self) -> None:
        """Create an LCD controller instance."""
        ...

    def lcd_init(
        self,
        init_data: Optional[bytearray] = None,
        width: int = ...,
        height: int = ...,
        clk: int = ...,
        data_line: int = ...,
        line_num: int = ...,
        type: int = ...,
        invalid_data: Optional[bytearray] = None,
        display_on_data: Optional[bytearray] = None,
        display_off_data: Optional[bytearray] = None,
        set_brightness_data: Optional[bytearray] = None,
        interface_type: int = 0,
        spi_mode: int = 0,
        cs_gpio: int = -1,
        *args: Any,
    ) -> int:
        """Initialize the LCD panel."""
        ...

    def lcd_clear(self, color: int) -> int:
        """Fill the entire screen with a 16-bit RGB565 color."""
        ...

    def lcd_write(
        self,
        buffer: Union[bytes, bytearray],
        start_x: int,
        start_y: int,
        end_x: int,
        end_y: int,
    ) -> int:
        """Write pixel buffer to a rectangular region."""
        ...

    def lcd_display_on(self) -> int:
        """Turn LCD display on."""
        ...

    def lcd_display_off(self) -> int:
        """Turn LCD display off."""
        ...

    def lcd_brightness(self, level: int) -> int:
        """Set LCD backlight brightness level."""
        ...

    def lcd_show(
        self,
        filename: str,
        start_x: int,
        start_y: int,
        h: int,
        w: int,
    ) -> int:
        """Display an image file on the LCD."""
        ...

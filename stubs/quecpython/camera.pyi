# MIT License - Cleanroom QuecPython type stubs
"""Camera preview, still capture, and barcode/QR scan module for QuecPython."""

from typing import Any, Callable, Optional


class camPreview:
    """Camera live preview controller."""

    def __init__(
        self,
        model: int,
        cam_w: int,
        cam_h: int,
        lcd_w: int,
        lcd_h: int,
        perview_level: int = 1,
    ) -> None:
        """Initialize camera preview pipeline."""
        ...

    def open(self) -> int:
        """Open camera preview."""
        ...

    def close(self) -> int:
        """Close camera preview."""
        ...


class camCapture:
    """Camera still image capture controller."""

    def __init__(
        self,
        model: int,
        cam_w: int,
        cam_h: int,
        perview_level: int,
        lcd_w: int,
        lcd_h: int,
    ) -> None:
        """Initialize camera capture."""
        ...

    def open(self) -> int:
        """Open camera."""
        ...

    def start(self, width: int, height: int, pic_name: str) -> int:
        """Capture image and save to pic_name."""
        ...

    def callback(self, cb: Callable[[Any], Any]) -> int:
        """Register capture completion callback."""
        ...

    def close(self) -> int:
        """Close camera."""
        ...


class camScandecode:
    """Camera barcode and QR code scanner."""

    def __init__(
        self,
        model: int,
        decode_level: int,
        cam_w: int,
        cam_h: int,
        perview_level: int,
        lcd_w: int,
        lcd_h: int,
    ) -> None:
        """Initialize camera barcode scanner."""
        ...

    def open(self) -> int:
        """Open scanner camera."""
        ...

    def start(self) -> int:
        """Start scanning."""
        ...

    def stop(self) -> int:
        """Stop scanning."""
        ...

    def pause(self) -> int:
        """Pause scanning."""
        ...

    def resume(self) -> int:
        """Resume scanning."""
        ...

    def callback(self, cb: Callable[[Any], Any]) -> int:
        """Register decoded barcode result callback."""
        ...

    def close(self) -> int:
        """Close scanner camera."""
        ...

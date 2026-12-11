# MIT License - Cleanroom QuecPython type stubs
"""HTTP Live Streaming (HLS) audio playback module for QuecPython."""

from typing import Optional


class hls_audio:
    """HLS / HTTP audio stream player."""

    def __init__(self, range: Optional[int] = None) -> None:
        """Create an HLS audio player."""
        ...

    def play(self, url: str) -> int:
        """Play audio stream from an HLS (.m3u8) or HTTP URL."""
        ...

    def pause(self, flag: int) -> int:
        """Pause (1) or resume (0) HLS playback."""
        ...

    def close(self) -> int:
        """Stop and release HLS audio playback."""
        ...

    def set_volume(self, volume: int) -> int:
        """Set playback volume."""
        ...

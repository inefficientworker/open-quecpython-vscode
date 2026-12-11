# MIT License - Cleanroom QuecPython type stubs
"""Audio playback, Text-to-Speech (TTS), and recording module for QuecPython."""

from typing import Any, Callable, Optional, Tuple


class Audio:
    """Audio file and stream playback controller."""

    AUDIO_FORMAT_AMR: int
    AUDIO_FORMAT_MP3: int
    AUDIO_FORMAT_WAV: int
    AUDIO_FORMAT_PCM: int

    def __init__(self, device: int = 0) -> None:
        """Initialize Audio playback on output device."""
        ...

    def play(self, priority: int, breakin: int, filename: str) -> int:
        """Play an audio file with priority and interrupt settings."""
        ...

    def stop(self) -> int:
        """Stop ongoing audio playback."""
        ...

    def stopAll(self) -> int:
        """Stop all queued and active audio playback."""
        ...

    def pause(self, flag: int) -> int:
        """Pause (1) or resume (0) playback."""
        ...

    def setVolume(self, vol: int) -> int:
        """Set playback volume (0-11)."""
        ...

    def getVolume(self) -> int:
        """Get current playback volume."""
        ...

    def setCallback(self, callback: Callable[[int], Any]) -> int:
        """Register playback state callback."""
        ...


class TTS:
    """Text-to-Speech synthesis engine."""

    def __init__(self, device: int = 0) -> None:
        """Initialize TTS engine on output device."""
        ...

    def play(
        self,
        priority: int,
        breakin: int,
        mode: int,
        string: str,
    ) -> int:
        """Synthesize and play text string."""
        ...

    def stop(self) -> int:
        """Stop current TTS playback."""
        ...

    def stopAll(self) -> int:
        """Stop all queued and active TTS playback."""
        ...

    def setVolume(self, vol: int) -> int:
        """Set TTS volume (0-9)."""
        ...

    def getVolume(self) -> int:
        """Get current TTS volume."""
        ...

    def setSpeed(self, speed: int) -> int:
        """Set TTS speech speed (0-9)."""
        ...

    def getSpeed(self) -> int:
        """Get current TTS speech speed."""
        ...

    def setCallback(self, callback: Callable[[int], Any]) -> int:
        """Register TTS state callback."""
        ...


class Record:
    """Audio recording controller."""

    def __init__(self, device: int = 0) -> None:
        """Initialize audio recorder on input device."""
        ...

    def start(self, file_name: str, seconds: int) -> int:
        """Start recording to file_name for up to seconds."""
        ...

    def stop(self) -> int:
        """Stop ongoing recording."""
        ...

    def isBusy(self) -> int:
        """Return 1 if recording is active, 0 otherwise."""
        ...

    def end_callback(self, callback: Callable[[Tuple[str, int, int]], Any]) -> int:
        """Register callback invoked when recording completes."""
        ...

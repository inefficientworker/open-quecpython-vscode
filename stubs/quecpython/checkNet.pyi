# MIT License - Cleanroom QuecPython type stubs
"""Network readiness verification helper for QuecPython."""

from typing import Tuple


class CheckNetwork:
    """Helper class to verify SIM, network registration, and PDP data call readiness."""

    def __init__(self, project_name: str, project_version: str) -> None:
        """Create a CheckNetwork instance with project metadata."""
        ...

    def poweron_print_once(self) -> None:
        """Print project name and version once on startup."""
        ...

    def wait_network_connected(self, timeout: int = 60) -> Tuple[int, int]:
        """Wait for cellular network and data call up to timeout seconds. Returns (stage, state)."""
        ...

    def check_datacall_status(self) -> int:
        """Check whether data call is currently active."""
        ...


def wait_network_connected(timeout: int = 60) -> Tuple[int, int]:
    """Wait until cellular network is connected within timeout seconds."""
    ...


def waitNetworkReady(timeout: int = 60) -> Tuple[int, int]:
    """Wait until network registration and data call are ready."""
    ...

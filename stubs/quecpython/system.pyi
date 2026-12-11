# MIT License - Cleanroom QuecPython type stubs
"""System configuration and REPL protection module for QuecPython."""


def replSetEnable(mode: int, password: str = "") -> int:
    """Configure REPL protection mode (0: open, 1: password, 2: disabled)."""
    ...


def replChangPswd(old_password: str, new_password: str) -> int:
    """Change REPL protection password."""
    ...

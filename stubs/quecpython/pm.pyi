# MIT License - Cleanroom QuecPython type stubs
"""Low-power sleep and wakelock management module for QuecPython."""


def create_wakelock(lock_name: str, name_len: int) -> int:
    """Create a named wakelock and return its handle, or -1 on failure."""
    ...


def delete_wakelock(lpm_fd: int) -> int:
    """Delete a wakelock by handle. Returns 0 on success, -1 on failure."""
    ...


def wakelock_lock(lpm_fd: int) -> int:
    """Acquire wakelock to prevent sleep. Returns 0 on success, -1 on failure."""
    ...


def wakelock_unlock(lpm_fd: int) -> int:
    """Release wakelock to allow sleep. Returns 0 on success, -1 on failure."""
    ...


def autosleep(sleep_flag: int) -> int:
    """Enable (1) or disable (0) automatic sleep mode."""
    ...


def get_wakelock_num() -> int:
    """Return the count of currently held wakelocks."""
    ...


def get_lpm_level() -> int:
    """Get current low-power sleep mode level."""
    ...

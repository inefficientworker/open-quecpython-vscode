# MIT License - Cleanroom QuecPython type stubs
"""POSIX error codes for MicroPython / QuecPython."""

from typing import Dict

EPERM: int
ENOENT: int
EIO: int
EBADF: int
EAGAIN: int
ENOMEM: int
EACCES: int
EEXIST: int
ENODEV: int
EISDIR: int
EINVAL: int
EPIPE: int
EADDRINUSE: int
ECONNABORTED: int
ECONNRESET: int
ENOBUFS: int
ENOTCONN: int
ETIMEDOUT: int
ECONNREFUSED: int
EHOSTUNREACH: int
EALREADY: int
EINPROGRESS: int
EOPNOTSUPP: int

errorcode: Dict[int, str]

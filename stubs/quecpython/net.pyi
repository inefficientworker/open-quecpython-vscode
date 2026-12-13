# MIT License - Cleanroom QuecPython type stubs
"""Cellular network information and configuration module for QuecPython."""

from typing import List, Tuple, Union, overload


def csqQueryPoll() -> int:
    """Query signal quality (CSQ value 0-31, 99 if unknown, or -1 on failure)."""
    ...


def getState() -> Union[Tuple[Tuple[int, int, int, int, int, int], Tuple[int, int, int, int, int, int]], int]:
    """Get voice and data network registration state tuples, or -1 on failure."""
    ...


def getModemFun() -> int:
    """Get current modem functionality mode (0: min, 1: full, 4: flight), or -1 on failure."""
    ...


def setModemFun(fun: int, rst: int = 0) -> int:
    """Set modem functionality mode and optional reset flag. Returns 0 on success, -1 on failure."""
    ...


def operatorName() -> Union[Tuple[str, str, str, str], int]:
    """Get operator name tuple (long_name, short_name, mcc, mnc), or -1 on failure."""
    ...


@overload
def getCellInfo() -> Union[Tuple[List[Tuple[int, ...]], List[Tuple[int, ...]], List[Tuple[int, ...]]], int]:
    """Get serving and neighboring cell information for GSM, UMTS, and LTE, or -1 on failure."""
    ...


@overload
def getCellInfo(
    sinr_enable: int,
) -> Union[Tuple[List[Tuple[int, ...]], List[Tuple[int, ...]], List[Tuple[int, ...]]], int]:
    """Get serving and neighboring cell information with optional SINR reporting flag, or -1 on failure."""
    ...


def getConfig() -> Union[Tuple[int, int], int]:
    """Get network mode and roaming configuration tuple (mode, roaming), or -1 on failure."""
    ...


def setConfig(mode: int, roaming: int = 1) -> int:
    """Set preferred network mode and roaming enable flag. Returns 0 on success, -1 on failure."""
    ...


def getSignal(sinr: int = 0) -> Union[Tuple[Tuple[int, int, int], Tuple[int, int, int, int]], int]:
    """Get detailed RF signal metrics (GW and LTE tuples), or -1 on failure."""
    ...

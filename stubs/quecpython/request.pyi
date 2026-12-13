# MIT License - Cleanroom QuecPython type stubs
"""HTTP/HTTPS client module (request) for QuecPython."""

from typing import Any, Dict, Iterator, Optional, Union


class Response:
    """HTTP response object."""

    status_code: int
    headers: Dict[str, str]
    content: Iterator[bytes]
    text: str

    def close(self) -> None:
        """Close the response stream."""
        ...

    def json(self) -> Any:
        """Parse response body as JSON."""
        ...


def request(
    method: str,
    url: str,
    data: Optional[Union[bytes, str]] = None,
    json: Any = None,
    headers: Optional[Dict[str, str]] = None,
    stream: Any = None,
    decode: bool = True,
    sizeof: int = 255,
    timeout: Optional[int] = None,
    ssl_params: Optional[Dict[str, Any]] = None,
) -> Response:
    """Send an HTTP/HTTPS request and return a Response."""
    ...


def get(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP GET request."""
    ...


def post(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP POST request."""
    ...


def put(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP PUT request."""
    ...


def patch(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP PATCH request."""
    ...


def delete(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP DELETE request."""
    ...


def head(
    url: str,
    data: Optional[Union[bytes, str]] = None,
    headers: Optional[Dict[str, str]] = None,
    decode: bool = True,
    sizeof: int = 255,
    ssl_params: Optional[Dict[str, Any]] = None,
    **kwargs: Any,
) -> Response:
    """Send an HTTP HEAD request."""
    ...

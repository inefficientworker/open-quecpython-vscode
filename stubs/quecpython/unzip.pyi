# MIT License - Cleanroom QuecPython type stubs
"""ZIP archive extraction helper module for QuecPython."""


class UnZipUtils:
    """ZIP archive extractor for QuecPython filesystems."""

    def __init__(self, zip_path: str, unzip_path: str) -> None:
        """Initialize extractor with source ZIP path and target directory."""
        ...

    def unzip(self) -> bool:
        """Extract all files from the ZIP archive."""
        ...

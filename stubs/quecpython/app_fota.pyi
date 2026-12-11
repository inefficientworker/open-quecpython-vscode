# MIT License - Cleanroom QuecPython type stubs
"""Application script OTA update (app_fota) module for QuecPython."""

from typing import Any, List, Optional, Tuple


class AppFotaPkgMount:
    """Mount manager for application FOTA packages."""

    def mount_disk(self) -> None:
        """Mount FOTA staging partition."""
        ...


class _AppFotaManager:
    """Application FOTA downloader and updater returned by app_fota.new()."""

    def download(self, url: str, file_name: str, headers: Optional[dict[str, str]] = None) -> int:
        """Download a single application file for OTA update."""
        ...

    def bulk_download(self, info: Optional[List[dict[str, str]]] = None) -> List[Any]:
        """Download multiple application files specified by [{'url': ..., 'file_name': ...}]."""
        ...

    def set_update_flag(self) -> None:
        """Mark pending application FOTA update to apply on next reboot."""
        ...

    def update(self) -> None:
        """Apply downloaded application files."""
        ...

    def app_fota_pkg_mount(self) -> None:
        """Mount application FOTA package filesystem."""
        ...


def new() -> _AppFotaManager:
    """Create and return an application FOTA manager instance."""
    ...

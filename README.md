# Open QuecPython for VS Code

English | [简体中文](README_zh.md)

Cross-platform, cleanroom, MIT-licensed Visual Studio Code extension for **Quectel QuecPython** cellular IoT development (Linux, macOS, and Windows).

## Installation

### VS Code Marketplace

1. Open the **Extensions** view in VS Code (`Ctrl+Shift+X` / `Cmd+Shift+X`).
2. Search for **Open QuecPython** (`inefficientworker.open-quecpython-vscode`) and click **Install**, or install from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=inefficientworker.open-quecpython-vscode).

Or install via the CLI:

```bash
code --install-extension inefficientworker.open-quecpython-vscode
```

### Open VSX Registry (VSCodium / VS Code Forks)

Install from the [Open VSX Registry](https://open-vsx.org/extension/inefficientworker/open-quecpython-vscode) or via the CLI:

```bash
codium --install-extension inefficientworker.open-quecpython-vscode
```

### GitHub Releases (Offline `.vsix` & Standalone `.pyi` Stubs)

1. Download `open-quecpython-vscode-<version>.vsix` from [GitHub Releases](https://github.com/inefficientworker/open-quecpython-vscode/releases).
2. Install via the CLI:
   ```bash
   code --install-extension open-quecpython-vscode-<version>.vsix
   ```
   Or in VS Code: open the **Extensions** view → click `...` (Views and More Actions) → **Install from VSIX...**.

> **Standalone IntelliSense Stubs**: Each GitHub Release also includes `quecpython-stubs-<version>.zip`, which you can extract and add to `extraPaths` / stub paths in other editors or type checkers (PyCharm, Neovim, Pyright, Mypy, etc.).

## Why this extension?

The Quectrl official [Quectel RTOS extension](https://marketplace.visualstudio.com/items?itemName=Quectel.quectel-rtos) is close source and its QuecPython function only supports Windows.

## Features

- **Serial Device Discovery & Classification**: Automatically detects Quectel USB modules (`0x2c7c`, including EC800M/EC600M `2c7c:6002`, EC600U/EC200U `2c7c:0901`/`0902`, EC600N/EC800N, BG95) and common USB-UART adapters (CP210x, CH340, FTDI), with interface role hints (`REPL?`, `AT?`, `DIAG?`, `Modem?`).
- **Interactive REPL Terminal**: Live VS Code terminal connected to the device's QuecPython REPL with Ctrl-C interrupt, Ctrl-D soft reset, and one-click execution of active files or selections.
- **Adaptive Protocol Engine**: Uses MicroPython Raw REPL (`Ctrl-A` / `Ctrl-D`) when supported and automatically falls back to Friendly/Paste REPL with sentinel framing when firmware disables Raw REPL.
- **Device File System Explorer**: Browse `/usr` and `/`, upload files or folders, download/view device scripts, create directories, rename/delete entries, and sync your local workspace to `/usr` (respecting `.quecpythonignore` and ignore globs).
- **AT Command Terminal**: Dedicated AT serial terminal with CRLF framing, command history, and a Quick Pick of common Quectel AT presets (`AT`, `ATI`, `AT+CSQ`, `AT+CPIN?`, `AT+CEREG?`, `AT+QVERSION`, etc.).
- **Cleanroom IntelliSense Stubs & Project Scaffolding**: Bundled `.pyi` stubs (`machine`, `modem`, `net`, `sim`, `dataCall`, `quecgnss`, `utime`, `uos`, etc.) with one-click project initialization and `python.analysis.extraPaths` configuration for Pylance/Pyright.

## Linux Serial Port Permissions

On Linux, non-root users need permission to access `/dev/ttyUSB*` or `/dev/ttyACM*` serial devices. If you encounter `EACCES: permission denied`, add your user to the appropriate serial group and re-login (or reboot):

- **Arch Linux / Manjaro** (`uucp` group):
  ```bash
  sudo usermod -aG uucp "$USER"
  ```
- **Ubuntu / Debian / Fedora** (`dialout` group):
  ```bash
  sudo usermod -aG dialout "$USER"
  ```

If ModemManager interferes with newly plugged Quectel modems, ensure your udev rules set `ENV{ID_MM_DEVICE_IGNORE}="1"` for `ATTRS{idVendor}=="2c7c"` where appropriate.

## Usage

1. Open the **QuecPython** icon in the VS Code Activity Bar.
2. Under **Devices & Ports**, click **Connect REPL Port** on your module's REPL interface (for EC800M-CN `2c7c:6002` on Linux, typically `if20` / `/dev/ttyUSB3`).
3. Optionally click **Connect AT Port** on the AT interface (typically `if03` / `/dev/ttyUSB1`).
4. Browse `/usr` in **Device File System**, run Python scripts directly from the editor title bar, or run **QuecPython: Sync Workspace to /usr**.
5. Run **QuecPython: Init Project** or **QuecPython: Configure IntelliSense Stubs** to enable Pylance autocomplete for QuecPython modules.

For all extension settings (baud rates, auto-connect, periodic serial port refresh, etc.), see [CONFIG.md](CONFIG.md).

## Development

```bash
pnpm install
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
pnpm run package
```

## License

[MIT](LICENSE)

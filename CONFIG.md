# Configuration Guide

English | [简体中文](CONFIG_zh.md)

All **Open QuecPython** settings live under the `openQuecPython.*` namespace and can be edited in VS Code **Settings** (`Ctrl+,` / `Cmd+,`) or directly in `settings.json`.

## Settings Reference

| Setting | Type | Default | Valid Values / Range | Description |
| --- | --- | --- | --- | --- |
| `openQuecPython.baudRate` | `number` | `115200` | `9600`, `19200`, `38400`, `57600`, `115200`, `230400`, `460800`, `921600` | Default baud rate for QuecPython REPL serial connections. |
| `openQuecPython.atBaudRate` | `number` | `115200` | `9600`, `19200`, `38400`, `57600`, `115200`, `230400`, `460800`, `921600` | Default baud rate for QuecPython AT command serial connections. |
| `openQuecPython.replMode` | `string` | `"auto"` | `"auto"`, `"raw"`, `"friendly"` | Protocol mode used for executing commands and file operations over REPL (`auto` tries Raw REPL first and falls back to Friendly/Paste REPL). |
| `openQuecPython.transferChunkSize` | `number` | `512` | `128`–`4096` | Raw byte chunk size per base64 transfer block during device file uploads and downloads. |
| `openQuecPython.defaultRemoteRoot` | `string` | `"/usr"` | `"/usr"`, `"/"` | Initial remote directory displayed in the Device File System explorer. |
| `openQuecPython.syncIgnorePatterns` | `string[]` | See below | Glob / path patterns | File and directory patterns excluded when syncing the workspace to `/usr`. |
| `openQuecPython.commandTimeoutMs` | `number` | `5000` | `500`–`60000` | Default timeout (in milliseconds) for REPL and AT protocol commands. |
| `openQuecPython.autoConnectLastPort` | `boolean` | `true` | `true` / `false` | Automatically connect to the last remembered REPL/AT serial port when detected with matching device identity. |
| `openQuecPython.autoRefreshPorts` | `boolean` | `false` | `true` / `false` | Periodically refresh the serial port list while disconnected. |
| `openQuecPython.autoRefreshIntervalMs` | `number` | `5000` | `1000`–`300000` | Interval (in milliseconds) between automatic serial port refreshes while disconnected. |
| `openQuecPython.promptAutoRefreshPorts` | `boolean` | `true` | `true` / `false` | Prompt once per session to enable periodic serial port refresh when opening the **Devices & Ports** view or manually refreshing ports. |

Default `openQuecPython.syncIgnorePatterns`:

```json
[
  ".git",
  ".vscode",
  "__pycache__",
  ".venv",
  "venv",
  "node_modules",
  "*.pyc",
  "*.pyo",
  ".DS_Store",
  "quecpython.json"
]
```

## Auto-Connect Behavior (`autoConnectLastPort`)

- **Independent REPL & AT tracking**: The extension remembers the last successfully connected REPL port and AT port separately in workspace state.
- **Device identity verification**: Alongside the serial port path (e.g., `/dev/ttyUSB3` or `COM5`), the extension records `vendorId`, `productId`, and `serialNumber`. Auto-connect only triggers when all four fields match, preventing accidental connection to an unrelated USB device that reused the same port name. `locationId` and `pnpId` are intentionally not checked so plugging into a different physical USB port still matches.
- **No retry after failure (in-memory only)**: On every port refresh (startup, manual refresh, or periodic refresh), the extension checks whether the remembered port is available. If an auto-connect attempt fails, the failure is recorded **in memory only** (never persisted to disk) and no further retries are attempted for that role until a connection for that role succeeds (or VS Code is reloaded).
- **Manual disconnect**: If you manually click **Disconnect**, auto-connect for that role is paused in memory until you connect again (or reload VS Code), preventing periodic refresh from immediately reconnecting. Unexpected disconnects (such as unplugging the USB cable) do **not** pause auto-connect.
- **Silent UX**: Auto-connect updates the status bar and sidebar quietly and logs events to the **Open QuecPython** Output channel without popping up terminals or error dialogs.

## Periodic Serial Port Refresh (`autoRefreshPorts`)

- **Only while disconnected**: The periodic timer runs only when disconnected (neither REPL nor AT connected, or a remembered role that is eligible for auto-connect is still disconnected). Once connected, polling stops automatically.
- **First-use prompt**: When `openQuecPython.autoRefreshPorts` is `false` and `openQuecPython.promptAutoRefreshPorts` is `true`, opening the **Devices & Ports** view or clicking **Refresh Serial Ports** prompts once per VS Code session with:
  - **Enable**: Sets `openQuecPython.autoRefreshPorts` to `true` in User settings.
  - **Configure Interval**: Prompts for an interval in milliseconds (`1000`–`300000`), saves `openQuecPython.autoRefreshIntervalMs`, and enables `openQuecPython.autoRefreshPorts` in User settings.
  - **Don't Ask Again**: Sets `openQuecPython.promptAutoRefreshPorts` to `false` in User settings (you can re-enable it anytime in Settings).

## Example `settings.json`

```json
{
  "openQuecPython.baudRate": 115200,
  "openQuecPython.atBaudRate": 115200,
  "openQuecPython.replMode": "auto",
  "openQuecPython.autoConnectLastPort": true,
  "openQuecPython.autoRefreshPorts": true,
  "openQuecPython.autoRefreshIntervalMs": 3000,
  "openQuecPython.promptAutoRefreshPorts": false
}
```

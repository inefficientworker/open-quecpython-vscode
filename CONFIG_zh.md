# 配置说明

[English](CONFIG.md) | 简体中文

**Open QuecPython** 的所有配置项均位于 `openQuecPython.*` 命名空间下，可在 VS Code **设置**（`Ctrl+,` / `Cmd+,`）界面中修改，或直接写入 `settings.json`。

## 配置项一览

| 配置项 | 类型 | 默认值 | 可选值 / 范围 | 说明 |
| --- | --- | --- | --- | --- |
| `openQuecPython.baudRate` | `number` | `115200` | `9600`, `19200`, `38400`, `57600`, `115200`, `230400`, `460800`, `921600` | QuecPython REPL 串口连接的默认波特率。 |
| `openQuecPython.atBaudRate` | `number` | `115200` | `9600`, `19200`, `38400`, `57600`, `115200`, `230400`, `460800`, `921600` | QuecPython AT 指令串口连接的默认波特率。 |
| `openQuecPython.replMode` | `string` | `"auto"` | `"auto"`, `"raw"`, `"friendly"` | REPL 命令执行与文件传输协议模式（`auto` 优先尝试 Raw REPL，不支持时自动回退至 Friendly/Paste REPL）。 |
| `openQuecPython.transferChunkSize` | `number` | `512` | `128`–`4096` | 上传或下载设备文件时，每个 base64 传输块的原始字节大小。 |
| `openQuecPython.defaultRemoteRoot` | `string` | `"/usr"` | `"/usr"`, `"/"` | 设备文件系统浏览器初始显示的远程根目录。 |
| `openQuecPython.syncIgnorePatterns` | `string[]` | 见下方 | Glob / 路径匹配模式 | 将工作区同步到 `/usr` 时忽略的文件和目录模式。 |
| `openQuecPython.commandTimeoutMs` | `number` | `5000` | `500`–`60000` | REPL 与 AT 协议命令的默认超时时间（毫秒）。 |
| `openQuecPython.autoConnectLastPort` | `boolean` | `true` | `true` / `false` | 刷新串口时自动连接上次记住的 REPL / AT 串口（需保证设备标识一致）。 |
| `openQuecPython.autoRefreshPorts` | `boolean` | `false` | `true` / `false` | 未连接时定时刷新串口列表。 |
| `openQuecPython.autoRefreshIntervalMs` | `number` | `5000` | `1000`–`300000` | 未连接时定时刷新串口的时间间隔（毫秒）。 |
| `openQuecPython.promptAutoRefreshPorts` | `boolean` | `true` | `true` / `false` | 首次打开 **Devices & Ports** 视图或手动刷新串口时，是否弹窗询问开启定时刷新。 |

`openQuecPython.syncIgnorePatterns` 默认值：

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

## 自动连接行为说明（`autoConnectLastPort`）

- **REPL 与 AT 独立记录**：扩展会在当前工作区状态中分别记住上次成功连接的 REPL 串口和 AT 串口。
- **设备标识校验**：除串口号（如 `/dev/ttyUSB3` 或 `COM5`）外，还会一并记录并校验 `vendorId`、`productId`、`serialNumber`，全部一致才会自动连接，防止串口号被其他 USB 设备复用时误连。刻意不校验 `locationId` / `pnpId`，因此换插到不同的物理 USB 接口仍可正常匹配。
- **失败不重试（仅存内存）**：每次刷新串口（启动时、手动刷新或定时刷新）都会检查上次记住的串口是否可连接；若自动连接失败，会在**内存中**记录该角色的失败状态（不持久化），后续刷新不再重试，直到该角色成功连接一次（或重启窗口）后清除失败记录。
- **手动断开不立即重连**：用户手动点击 **Disconnect** 后，该角色的自动连接会在内存中暂停，直到用户再次连接成功（或重启窗口）后恢复，避免刚断开又被定时刷新连上。若是 USB 拔线等意外断开，则**不会**暂停自动连接，重新插回后可在刷新时自动恢复连接。
- **静默体验**：自动连接成功时仅更新状态栏/侧边栏并记录到 **Open QuecPython** 输出面板，不主动弹出终端；失败时仅记录到输出面板，不弹出错误提示框。

## 定时刷新串口说明（`autoRefreshPorts`）

- **仅在未连接时定时刷新**：仅在未连接状态下运行定时刷新（REPL 与 AT 均未连接，或某个已记住且可尝试自动连接的角色仍未连接）；连接完成后自动停止轮询。
- **首次询问弹窗**：当 `openQuecPython.autoRefreshPorts` 为 `false` 且 `openQuecPython.promptAutoRefreshPorts` 为 `true` 时，首次打开 **Devices & Ports** 视图或点击 **Refresh Serial Ports** 会在本次会话中弹窗询问一次：
  - **Enable**：在全局用户设置中将 `openQuecPython.autoRefreshPorts` 设为 `true`。
  - **Configure Interval**：输入自定义刷新间隔（`1000`–`300000` 毫秒），保存 `openQuecPython.autoRefreshIntervalMs` 并在全局用户设置中开启定时刷新。
  - **Don't Ask Again**：在全局用户设置中将 `openQuecPython.promptAutoRefreshPorts` 设为 `false`（之后随时可在设置中重新打开）。

## `settings.json` 配置示例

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

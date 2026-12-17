# Open QuecPython for VS Code

[English](README.md) | 简体中文

跨平台、净室实现、MIT 开源协议的 Visual Studio Code 扩展，用于 **移远（Quectel）QuecPython** 蜂窝物联网模块开发（支持 Linux、macOS 和 Windows）。

## 安装方式

### VS Code Marketplace

1. 在 VS Code 中打开 **扩展** 视图（`Ctrl+Shift+X` / `Cmd+Shift+X`）。
2. 搜索 **Open QuecPython**（`inefficientworker.open-quecpython-vscode`）并点击 **安装**，或直接访问 [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=inefficientworker.open-quecpython-vscode)。

也可以通过命令行安装：

```bash
code --install-extension inefficientworker.open-quecpython-vscode
```

### Open VSX Registry（VSCodium / 其他 VS Code 分支）

可从 [Open VSX Registry](https://open-vsx.org/extension/inefficientworker/open-quecpython-vscode) 安装，或通过命令行安装：

```bash
codium --install-extension inefficientworker.open-quecpython-vscode
```

### GitHub Releases（离线 `.vsix` 与独立 `.pyi` 类型存根）

1. 前往 [GitHub Releases](https://github.com/inefficientworker/open-quecpython-vscode/releases) 下载 `open-quecpython-vscode-<version>.vsix`。
2. 通过命令行安装：
   ```bash
   code --install-extension open-quecpython-vscode-<version>.vsix
   ```
   或在 VS Code 中打开 **扩展** 视图 → 点击右上角 `...`（视图和更多操作）→ **从 VSIX 安装...**。

> **独立 IntelliSense Stubs**：每次 GitHub Release 也会附带 `quecpython-stubs-<version>.zip`，解压后可在 PyCharm、Neovim、Pyright、Mypy 等其他编辑器或类型检查工具中将其添加到 `extraPaths` / stub 路径使用。

## 为什么需要这个插件？

移远官方的[Quectel RTOS 拓展](https://marketplace.visualstudio.com/items?itemName=Quectel.quectel-rtos) 闭源且其 QuecPython 功能仅支持 Windows。

## 主要功能

- **串口设备发现与识别**：自动检测移远 USB 模块（`0x2c7c`，包括 EC800M/EC600M `2c7c:6002`、EC600U/EC200U `2c7c:0901`/`0902`、EC600N/EC800N、BG95）及常见 USB 转串口芯片（CP210x、CH340、FTDI），并提供接口用途提示（`REPL?`、`AT?`、`DIAG?`、`Modem?`）。
- **交互式 REPL 终端**：在 VS Code 终端中实时连接设备的 QuecPython REPL，支持 Ctrl-C 中断、Ctrl-D 软复位，以及一键在设备上运行当前文件或选中代码片段。
- **自适应协议引擎**：优先使用 MicroPython Raw REPL（`Ctrl-A` / `Ctrl-D`），当固件禁用 Raw REPL 时自动回退至带哨兵帧的 Friendly/Paste REPL。
- **设备文件系统浏览器**：浏览 `/usr` 和 `/`，支持上传文件/文件夹、下载与查看设备脚本、新建目录、重命名/删除条目，以及将本地工作区同步至 `/usr`（遵循 `.quecpythonignore` 和忽略规则）。
- **AT 指令终端**：独立的 AT 串口终端，支持 CRLF 帧封装、历史记录以及常用移远 AT 预设快捷菜单（`AT`、`ATI`、`AT+CSQ`、`AT+CPIN?`、`AT+CEREG?`、`AT+QVERSION` 等）。
- **净室 IntelliSense Stubs 与项目脚手架**：内置 `.pyi` 类型存根（`machine`、`modem`、`net`、`sim`、`dataCall`、`quecgnss`、`utime`、`uos` 等），支持一键初始化项目并自动配置 Pylance/Pyright 的 `python.analysis.extraPaths`。

## Linux 串口权限配置

在 Linux 上，非 root 用户需要具备访问 `/dev/ttyUSB*` 或 `/dev/ttyACM*` 串口设备的权限。如果遇到 `EACCES: permission denied`，请将当前用户加入对应的串口用户组后重新登录（或重启）：

- **Arch Linux / Manjaro**（`uucp` 组）：
  ```bash
  sudo usermod -aG uucp "$USER"
  ```
- **Ubuntu / Debian / Fedora**（`dialout` 组）：
  ```bash
  sudo usermod -aG dialout "$USER"
  ```

如果 ModemManager 干扰新插入的移远模块，请在 udev 规则中针对 `ATTRS{idVendor}=="2c7c"` 视情况配置 `ENV{ID_MM_DEVICE_IGNORE}="1"`。

## 使用方法

1. 在 VS Code 左侧活动栏中点击 **QuecPython** 图标。
2. 在 **Devices & Ports** 中，点击模块 REPL 接口旁的 **Connect REPL Port**（例如 EC800M-CN `2c7c:6002` 在 Linux 上通常为 `if20` / `/dev/ttyUSB3`）。
3. 按需在 AT 接口上点击 **Connect AT Port**（通常为 `if03` / `/dev/ttyUSB1`）。
4. 在 **Device File System** 中浏览 `/usr`，通过编辑器标题栏直接运行 Python 脚本，或执行 **QuecPython: Sync Workspace to /usr** 同步工作区。
5. 运行 **QuecPython: Init Project** 或 **QuecPython: Configure IntelliSense Stubs** 为 QuecPython 模块启用 Pylance 自动补全。

完整的扩展配置项说明（波特率、自动连接上次串口、定时刷新串口等）请参阅 [CONFIG_zh.md](CONFIG_zh.md)。

## 本地开发与构建

```bash
pnpm install
pnpm run lint
pnpm run typecheck
pnpm test
pnpm run build
pnpm run package
```

## 开源协议

[MIT](LICENSE)

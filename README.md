# Eagle Plugin FFmpeg（社区维护版）

Eagle 官方 FFmpeg 依赖插件的社区维护版本，仅维护 **Windows x64** 平台。上游仓库：[eagle-app/eagle-plugin-ffmpeg](https://github.com/eagle-app/eagle-plugin-ffmpeg)。

| 项目 | 值 |
|---|---|
| 插件版本 | 9.1.0 |
| FFmpeg 版本 | 9.1（[gyan.dev](https://www.gyan.dev/ffmpeg/builds/) full build，GPLv3） |
| 插件 ID | `ffmpeg-win-x64`（与官方一致，可直接替换官方版本） |
| 显示名称 | FFmpeg (Community Maintained)（8 语言本地化） |
| 运行平台 | Windows 10/11 x64 |
| Eagle 版本要求 | 4.0 beta 7 及以上 |

## 工作原理

本插件为**依赖型插件**，不包含可执行代码，仅向 Eagle 及其他插件提供 FFmpeg 二进制（`ffmpeg.exe`、`ffprobe.exe`）。其他插件在 `manifest.json` 中声明 `"dependencies": ["ffmpeg"]` 后，通过 `eagle.extraModule.ffmpeg.getPaths()` 获取二进制路径。API 契约参见 [Eagle Plugin API — FFmpeg 额外组件](https://developer.eagle.cool/plugin-api/zh-cn/extra-module/ffmpeg)。

```mermaid
flowchart LR
    A["第三方插件<br/>dependencies: [ffmpeg]"] --> B["Eagle<br/>extraModule.ffmpeg"]
    B -->|"getPaths()"| C["本插件目录<br/>ffmpeg.exe / ffprobe.exe"]
    B -->|"未安装时 install()"| D["插件中心<br/>官方 FFmpeg 插件"]
```

与官方版本的差异：FFmpeg 二进制升级至 9.1；显示名称增加社区维护标识；插件 ID、二进制文件名、logo 保持不变，Eagle 的依赖识别不受影响。

## 安装

1. 从 [Releases](https://github.com/hershate/eagle-plugin-ffmpeg/releases) 下载 `eagle-ffmpeg-win-x64-<版本>.zip`（本地构建产物位于 `dist/`）。
2. 将压缩包内容解压到 `%APPDATA%\Eagle\Plugins\ffmpeg-win-x64\`（目录名必须与插件 ID 一致，`manifest.json` 位于该目录根部）。已安装官方 FFmpeg 插件时，直接覆盖该目录。
3. 重启 Eagle。

Git Bash 一键安装（Windows 自带 bsdtar 支持 zip）：

```bash
mkdir -p "$APPDATA/Eagle/Plugins/ffmpeg-win-x64"
/c/Windows/System32/tar.exe -xf dist/eagle-ffmpeg-win-x64-9.1.0.zip \
  -C "$APPDATA/Eagle/Plugins/ffmpeg-win-x64" --strip-components=1
```

注意事项：

- **不要使用插件面板的「导入本地项目」**：该入口仅把文件夹路径注册进本地开发插件清单，不参与 FFmpeg 依赖解析。Eagle 代码中 `extraModule.ffmpeg` 硬编码读取 `userData/Plugins/ffmpeg-win-x64/`，`isInstalled()` 仅检查该目录存在。
- **不要直接使用仓库 `src/` 目录**：源文件化设计下 `src/` 不含二进制，完整插件来自 zip 或 `scripts/update.mjs` 的组装产物。

## 更新与打包

仓库采用源文件化结构：`src/` 存放插件源文件（manifest、locales、logo），FFmpeg 二进制不入库，由脚本按需从 gyan.dev 下载并校验 sha256。

```mermaid
flowchart TD
    A["node scripts/update.mjs"] --> B["获取 gyan.dev 最新 release 版本号"]
    B --> C["下载 ffmpeg-release-full.7z"]
    C --> D["sha256 校验"]
    D --> E["解压并确认二进制版本"]
    E --> F["组装插件目录<br/>src + 二进制 + 许可证"]
    F --> G["同步 manifest 版本号"]
    G --> H["打包 dist/*.zip 并输出 sha256"]
```

环境依赖：Node ≥ 18；[Bandizip](https://www.bandizip.com/)（`bz.exe`）或 [7-Zip](https://www.7-zip.org/)（`7z.exe`）用于解压与打包。

常用命令：

| 命令 | 用途 |
|---|---|
| `node scripts/update.mjs` | 更新到最新 FFmpeg release 并打包 |
| `node scripts/update.mjs --version 9.1` | 指定 FFmpeg 版本 |
| `node scripts/update.mjs --skip-download` | 复用本地缓存（仍校验 sha256） |
| `node scripts/smoke-test.mjs` | 对组装目录运行冒烟测试 |

## 验证

冒烟测试使用 ffmpeg `testsrc2`/`sine` 源自动生成测试媒体，覆盖：常见容器与编解码器（H.264/HEVC/AV1/VP9/MPEG-4，mp4/mkv/webm/avi/mov/ts）、音频格式（mp3/flac/ogg/wav）、缩略图提取（JPG/PNG）、ffprobe JSON 输出、转码与滤镜链、硬件编码器编译包含（NVENC/AMF/QSV）。测试报告位于 `note/report/`，编码基准位于 `note/report/perf/`。

## 许可证

- FFmpeg 二进制：GPLv3（gyan.dev full build）。许可证文本随包分发（`LICENSE`），构建说明与源码链接见包内 `README.txt`。
- FFmpeg 源码：[ffmpeg.org/releases](https://ffmpeg.org/releases/)；gyan.dev 构建脚本：[GyanD/codexffmpeg](https://github.com/GyanD/codexffmpeg)。
- 插件源文件（manifest、locales、logo）来自 Eagle 官方插件。

## 文档

维护要点、API 契约与版本记录见 [note/](note/) 目录。
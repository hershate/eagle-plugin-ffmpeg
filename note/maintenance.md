# 维护要点

本文档记录 Eagle FFmpeg 依赖插件（Windows x64）社区维护版的技术契约、构建来源与更新流程。API 唯一参考：[Eagle Plugin API](https://developer.eagle.cool/plugin-api/zh-cn)。

## 1. 插件定位与 API 契约

本插件是依赖型插件（无 JS 代码），向 Eagle 生态提供 FFmpeg 二进制。契约要素：

| 要素 | 值 | 约束来源 |
|---|---|---|
| 插件 ID | `ffmpeg-win-x64` | Eagle 依赖识别与安装路径均使用 ID，不可变更 |
| 二进制文件名 | `ffmpeg.exe`、`ffprobe.exe` | `extraModule.ffmpeg.getPaths()` 返回 `{ffmpeg, ffprobe}` 两个路径 |
| platform / arch | `win` / `x64` | 仅维护 Windows x64 |
| manifest 版本 | FFmpeg `major.minor.0` | 与官方命名惯例一致（6.1.0 ↔ FFmpeg 6.1） |
| Eagle 最低版本 | 4.0 beta 7 | [FFmpeg 额外组件文档](https://developer.eagle.cool/plugin-api/zh-cn/extra-module/ffmpeg) |

调用方 API（文档摘录）：

- `eagle.extraModule.ffmpeg.isInstalled()` — 检查依赖插件是否安装
- `eagle.extraModule.ffmpeg.install()` — 打开插件中心安装页
- `eagle.extraModule.ffmpeg.getPaths()` — 返回 `{ffmpeg, ffprobe}` 二进制路径
- 缩略图插件入口参数 `extraModule.ffmpeg.paths` 同上

维护本插件时，上述契约的任何一项都不可破坏；升级仅替换二进制与版本号。

## 2. 包结构

| 路径 | 说明 | 入库 |
|---|---|---|
| `src/manifest.json` | 插件清单 | 是 |
| `src/_locales/*.json` | 8 语言名称（en/zh_TW/zh_CN/ja_JP/es_ES/ru_RU/de_DE/ko_KR） | 是 |
| `src/logo.png` | 官方 logo（沿用） | 是 |
| `ffmpeg.exe` / `ffprobe.exe` | gyan.dev full build 二进制 | 否，按需下载 |
| `LICENSE`、`README.txt` | 构建自带许可证（GPLv3 全文）与构建说明（含源码 commit 链接） | 否，打包时从构建复制 |
| `scripts/update.mjs` | 更新与打包脚本 | 是 |
| `scripts/smoke-test.mjs` | 冒烟测试脚本 | 是 |
| `build/`、`dist/`、`TEMP/` | 构建中间产物、最终 zip、临时测试区 | 否（gitignore） |

## 3. 构建来源与版本策略

- 来源：[gyan.dev](https://www.gyan.dev/ffmpeg/builds/) **release full build**（静态、GPLv3、完整外部库、含 NVENC/AMF/QSV 硬件加速编码）。
- 版本发现：`https://www.gyan.dev/ffmpeg/builds/release-version`（单行文本）。
- 下载：最新版使用稳定文件名 `ffmpeg-release-full.7z`；历史版本使用 `ffmpeg-<版本>-full_build.7z`。
- 校验：下载后必须通过同名 `.sha256` 文件校验；解压后执行 `ffmpeg -version` 确认 major.minor 与目标一致。
- 插件版本号 = FFmpeg `major.minor.0`，由脚本自动同步至 `src/manifest.json`。
- Windows 版本支持：gyan.dev 自 release 7.0 起不再支持 Windows 7/8，本插件要求 Windows 10/11 x64。

## 4. 更新流程

```mermaid
flowchart TD
    A["读取 release-version"] --> B["下载 full build 7z"]
    B --> C{"sha256 一致?"}
    C -->|否| X["终止"]
    C -->|是| D["解压 build/ffmpeg-版本/"]
    D --> E{"ffmpeg -version<br/>major.minor 匹配?"}
    E -->|否| X
    E -->|是| F["组装 build/staging/eagle-ffmpeg-win-x64/"]
    F --> G["同步 src/manifest.json 版本"]
    G --> H["打包 dist/eagle-ffmpeg-win-x64-插件版本.zip"]
    H --> I["输出 zip sha256"]
    I --> J["node scripts/smoke-test.mjs 验证"]
    J --> K["提交 manifest 变更 / 合并 / tag / Release"]
```

## 5. 分发与安装

- 分发格式：zip（Windows 10+ 原生解压），附 GitHub Release，tag = 插件版本号。
- zip 根目录：`eagle-ffmpeg-win-x64/`（与官方安装包命名一致）。
- 安装目录：`%APPDATA%\Eagle\Plugins\ffmpeg-win-x64\`，目录名必须与插件 ID 一致。
- 官方插件中心投稿需经 Eagle 导出 `.eagleplugin`（[打包文档](https://developer.eagle.cool/plugin-api/zh-cn/distribution/package)），本仓库不做中心投稿，仅 GitHub 分发。

### 依赖解析机制（本机 Eagle app.asar 内 extra-module.js 核实）

```js
PLUGINS_PATH = userData/Plugins
moduleName   = `ffmpeg-${os}-${arch}`        // win x64 → ffmpeg-win-x64
modulePath   = PLUGINS_PATH/ffmpeg-win-x64
isInstalled  = fs.existsSync(modulePath)     // 仅检查目录存在
getPaths     = { ffmpeg: modulePath/ffmpeg.exe, ffprobe: modulePath/ffprobe.exe }
install()    = 打开插件中心对应插件页
```

结论：

1. FFmpeg 依赖解析路径**硬编码**，与插件面板的本地开发插件清单（`localStorage['PLUGIN_LOCAL_PLUGINS']`）无关。「导入本地项目」菜单（`pluginModule.localPlugin.load`，目录选择对话框）仅注册路径供开发加载，**不能**使插件成为 FFmpeg 依赖提供者。
2. `isInstalled()` 只检查目录存在；目录在而 exe 缺失时依赖方获得无效路径。安装必须使用含二进制的完整包。
3. 依赖声明检查（`dependencies: ["ffmpeg"]`）同样调用上述 `isInstalled()`，未安装时弹出插件中心安装提示。

## 6. 验证策略

仅二进制冒烟测试，不修改本机 Eagle 环境。测试媒体全部由 ffmpeg 自动生成（`testsrc2`/`sine`），覆盖：

| 类别 | 覆盖项 |
|---|---|
| 视频容器/编码 | mp4(H.264/AV1)、mkv(HEVC)、webm(VP9)、avi(MPEG-4)、mov(H.264)、ts(H.264) |
| 音频 | mp3、flac、ogg(vorbis)、wav(pcm) |
| Eagle 核心用途 | 定点缩略图提取（JPG/PNG）、ffprobe JSON（format/streams） |
| 处理链 | 转码 + scale 滤镜 |
| 编译覆盖 | 解码器 h264/hevc/av1/vp9/vvc；编码器 libx264/libx265/libsvtav1/libvpx-vp9/aac/mp3/opus；硬件编码器 nvenc/amf/qsv（仅验证编译包含） |
| 基准 | 1080p libx264 veryfast、720p libx265 ultrafast 各 90 帧 |

报告输出：`note/report/smoke-test-<插件版本>.md`、`note/report/perf/ffmpeg-<版本>-encode-bench.md`。

## 7. 目录与清理规范

- 临时测试一律使用项目内 `TEMP/`，测试完成后清理（脚本默认自动清理测试媒体）。
- `build/`、`dist/` 为 gitignore 的构建产物目录；`dist/` 保留最终 zip 供 Release 上传与本地安装。
- git 提交细粒度进行；版本稳定后合并主分支并发布 Release。
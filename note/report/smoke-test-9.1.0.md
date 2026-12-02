# 冒烟测试报告：FFmpeg 依赖插件 9.1.0

- 日期：2026-12-02
- FFmpeg：ffmpeg version 9.1-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers
- 平台：Windows x64（10.0.26300）
- CPU：AMD Ryzen 9 7945HX with Radeon Graphics        
- 结果：**43 通过 / 0 失败**（共 43 项）

| 测试项 | 结果 | 详情 |
|---|---|---|
| ffmpeg 版本与 manifest 一致 | PASS | ffmpeg version 9.1-full_build-www.gyan.dev Copyright (c) 2000-2026 the FFmpeg developers |
| ffprobe 可执行 | PASS | ffprobe version 9.1-full_build-www.gyan.dev Copyright (c) 2007-2026 the FFmpeg developers |
| manifest 身份字段 | PASS | id=ffmpeg-win-x64 platform=win arch=x64 version=9.1.0 |
| locale 文件完整（8 语言） | PASS |  |
| 二进制体积正常（full build） | PASS | ffmpeg 220MB / ffprobe 220MB |
| 生成+探测 h264_mp4 | PASS | v=h264 a=aac dur=3.00s |
| 缩略图 JPG h264_mp4 | PASS | 62842 bytes |
| 生成+探测 hevc_mkv | PASS | v=hevc a=aac dur=3.02s |
| 缩略图 JPG hevc_mkv | PASS | 63008 bytes |
| 生成+探测 av1_mp4 | PASS | v=av1 a=aac dur=3.00s |
| 缩略图 JPG av1_mp4 | PASS | 72048 bytes |
| 生成+探测 vp9_webm | PASS | v=vp9 a=opus dur=3.01s |
| 缩略图 JPG vp9_webm | PASS | 67514 bytes |
| 生成+探测 mpeg4_avi | PASS | v=mpeg4 a=mp3 dur=3.03s |
| 缩略图 JPG mpeg4_avi | PASS | 63064 bytes |
| 生成+探测 h264_mov | PASS | v=h264 a=aac dur=3.00s |
| 缩略图 JPG h264_mov | PASS | 62842 bytes |
| 生成+探测 h264_ts | PASS | v=h264 a=aac dur=3.02s |
| 缩略图 JPG h264_ts | PASS | 65006 bytes |
| 缩略图 PNG | PASS | 169475 bytes |
| 生成+探测 audio_mp3 | PASS | a=mp3 dur=3.00s |
| 生成+探测 audio_flac | PASS | a=flac dur=3.00s |
| 生成+探测 audio_ogg | PASS | a=vorbis dur=3.00s |
| 生成+探测 audio_wav | PASS | a=pcm_s16le dur=3.00s |
| 转码+scale 滤镜 | PASS | 输出 640x360 |
| 解码器 h264 | PASS |  |
| 解码器 hevc | PASS |  |
| 解码器 av1 | PASS |  |
| 解码器 vp9 | PASS |  |
| 解码器 vvc | PASS |  |
| 编码器 libx264 | PASS |  |
| 编码器 libx265 | PASS |  |
| 编码器 libsvtav1 | PASS |  |
| 编码器 libvpx-vp9 | PASS |  |
| 编码器 aac | PASS |  |
| 编码器 libmp3lame | PASS |  |
| 编码器 libopus | PASS |  |
| 硬件编码器 h264_nvenc（编译包含） | PASS |  |
| 硬件编码器 hevc_nvenc（编译包含） | PASS |  |
| 硬件编码器 h264_amf（编译包含） | PASS |  |
| 硬件编码器 h264_qsv（编译包含） | PASS |  |
| 基准 1080p libx264 veryfast | PASS | 0.33s / 269.2 fps（90 帧） |
| 基准 720p libx265 ultrafast | PASS | 0.30s / 302.1 fps（90 帧） |

测试媒体由 ffmpeg testsrc2/sine 源自动生成，测试完成后已清理。

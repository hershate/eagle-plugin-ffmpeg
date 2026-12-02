# 编码基准：FFmpeg 9.1（gyan.dev full build）

- 日期：2026-12-02
- CPU：AMD Ryzen 9 7945HX with Radeon Graphics        
- 方法：testsrc2 生成 3 秒 30fps 视频，编码 90 帧，计时含进程启动开销

| 用例 | 耗时 (s) | 帧率 (fps) |
|---|---|---|
| 1080p libx264 veryfast | 0.33 | 269.2 |
| 720p libx265 ultrafast | 0.30 | 302.1 |

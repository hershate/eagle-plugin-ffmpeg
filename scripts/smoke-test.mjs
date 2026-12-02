#!/usr/bin/env node
/**
 * Eagle FFmpeg 依赖插件（Windows x64）冒烟测试
 *
 * 测试对象：组装完成的插件目录（默认 build/staging/eagle-ffmpeg-win-x64）。
 * 测试媒体全部由 ffmpeg 的 testsrc2/sine 源自动生成，覆盖常见容器、
 * 编解码器、缩略图提取（Eagle 核心用途）、ffprobe JSON 输出与转码滤镜。
 *
 * 用法：
 *   node scripts/smoke-test.mjs                 测试默认组装目录
 *   node scripts/smoke-test.mjs --plugin <dir>  指定插件目录
 *   node scripts/smoke-test.mjs --keep-media    保留生成的测试媒体（默认清理）
 *
 * 报告：note/report/smoke-test-<插件版本>.md
 *       note/report/perf/ffmpeg-<版本>-encode-bench.md
 * 退出码：0 全部通过；1 存在失败。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
function opt(name, dflt) {
  const i = argv.indexOf(name);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : dflt;
}
const PLUGIN = resolve(opt('--plugin', join(ROOT, 'build', 'staging', 'eagle-ffmpeg-win-x64')));
const KEEP_MEDIA = argv.includes('--keep-media');
const MEDIA = join(ROOT, 'TEMP', 'smoke-media');
const FFMPEG = join(PLUGIN, 'ffmpeg.exe');
const FFPROBE = join(PLUGIN, 'ffprobe.exe');

const results = [];
function record(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

function run(exe, args, timeout = 180000) {
  const r = spawnSync(exe, args, { windowsHide: true, encoding: 'utf8', timeout, maxBuffer: 64 * 1048576 });
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '', error: r.error };
}

function ffprobeJson(file) {
  const r = run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  if (r.status !== 0) throw new Error(`ffprobe 失败：${r.stderr.slice(0, 300)}`);
  return JSON.parse(r.stdout);
}

// ---------- 测试定义 ----------
const VIDEO_SAMPLES = [
  { id: 'h264_mp4',  file: 'h264.mp4',  vcodec: 'libx264',    acodec: 'aac',        vopts: ['-preset', 'veryfast'],           expectV: 'h264' },
  { id: 'hevc_mkv',  file: 'hevc.mkv',  vcodec: 'libx265',    acodec: 'aac',        vopts: ['-preset', 'ultrafast'],          expectV: 'hevc' },
  { id: 'av1_mp4',   file: 'av1.mp4',   vcodec: 'libsvtav1',  acodec: 'aac',        vopts: ['-preset', '10'],                 expectV: 'av1' },
  { id: 'vp9_webm',  file: 'vp9.webm',  vcodec: 'libvpx-vp9', acodec: 'libopus',    vopts: ['-deadline', 'realtime', '-cpu-used', '8'], expectV: 'vp9' },
  { id: 'mpeg4_avi', file: 'mpeg4.avi', vcodec: 'mpeg4',      acodec: 'libmp3lame', vopts: ['-q:v', '5'],                     expectV: 'mpeg4' },
  { id: 'h264_mov',  file: 'h264.mov',  vcodec: 'libx264',    acodec: 'aac',        vopts: ['-preset', 'veryfast'],           expectV: 'h264' },
  // TS 无索引且真实广播流关键帧密集，强制 1 秒 GOP 以保证 -ss 输入定位可复现
  { id: 'h264_ts',   file: 'h264.ts',   vcodec: 'libx264',    acodec: 'aac',        vopts: ['-preset', 'veryfast', '-g', '30'], expectV: 'h264' },
];
const AUDIO_SAMPLES = [
  { id: 'audio_mp3',  file: 'audio.mp3',  acodec: 'libmp3lame', expectA: 'mp3' },
  { id: 'audio_flac', file: 'audio.flac', acodec: 'flac',       expectA: 'flac' },
  { id: 'audio_ogg',  file: 'audio.ogg',  acodec: 'libvorbis',  expectA: 'vorbis' },
  { id: 'audio_wav',  file: 'audio.wav',  acodec: 'pcm_s16le',  expectA: 'pcm_s16le' },
];

function genVideo(s) {
  const out = join(MEDIA, s.file);
  const r = run(FFMPEG, [
    '-hide_banner', '-v', 'error', '-y',
    '-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=3',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=3',
    '-c:v', s.vcodec, ...s.vopts, '-pix_fmt', 'yuv420p',
    '-c:a', s.acodec, '-shortest', out,
  ]);
  if (r.status !== 0) throw new Error(r.stderr.slice(0, 300));
  return out;
}

function main() {
  if (!existsSync(FFMPEG) || !existsSync(FFPROBE)) {
    console.error(`插件目录不完整：${PLUGIN}（缺少 ffmpeg.exe / ffprobe.exe）。请先运行 scripts/update.mjs。`);
    process.exit(1);
  }
  rmSync(MEDIA, { recursive: true, force: true });
  mkdirSync(MEDIA, { recursive: true });

  // 1. 版本与 manifest 一致性
  const manifest = JSON.parse(readFileSync(join(PLUGIN, 'manifest.json'), 'utf8'));
  const verOut = run(FFMPEG, ['-version']);
  const verLine = verOut.stdout.split('\n')[0];
  const m = verLine.match(/ffmpeg version (\d+\.\d+(?:\.\d+)?)/);
  const binVersion = m ? m[1] : 'unknown';
  const expectMM = manifest.version.split('.').slice(0, 2).join('.');
  record('ffmpeg 版本与 manifest 一致', binVersion.split('.').slice(0, 2).join('.') === expectMM, verLine.trim());
  const probeVer = run(FFPROBE, ['-version']).stdout.split('\n')[0];
  record('ffprobe 可执行', probeVer.includes('ffprobe version'), probeVer.trim());
  record('manifest 身份字段', manifest.id === 'ffmpeg-win-x64' && manifest.platform === 'win' && manifest.arch === 'x64',
    `id=${manifest.id} platform=${manifest.platform} arch=${manifest.arch} version=${manifest.version}`);
  const langsOk = manifest.languages.every((l) => existsSync(join(PLUGIN, '_locales', `${l}.json`)));
  record('locale 文件完整（8 语言）', langsOk && manifest.languages.length === 8);
  record('二进制体积正常（full build）', statSync(FFMPEG).size > 50 * 1048576 && statSync(FFPROBE).size > 50 * 1048576,
    `ffmpeg ${(statSync(FFMPEG).size / 1048576).toFixed(0)}MB / ffprobe ${(statSync(FFPROBE).size / 1048576).toFixed(0)}MB`);

  // 2. 视频样本：生成 → ffprobe → 缩略图
  for (const s of VIDEO_SAMPLES) {
    try {
      const file = genVideo(s);
      const info = ffprobeJson(file);
      const v = info.streams.find((x) => x.codec_type === 'video');
      const a = info.streams.find((x) => x.codec_type === 'audio');
      const dur = parseFloat(info.format.duration);
      const probeOk = v?.codec_name === s.expectV && v.width === 1280 && v.height === 720 && a && dur >= 2.5;
      record(`生成+探测 ${s.id}`, probeOk, `v=${v?.codec_name} a=${a?.codec_name} dur=${dur.toFixed(2)}s`);
      const jpg = join(MEDIA, `${s.id}_thumb.jpg`);
      const r = run(FFMPEG, ['-hide_banner', '-v', 'error', '-y', '-ss', '1', '-i', file, '-frames:v', '1', '-q:v', '2', jpg]);
      record(`缩略图 JPG ${s.id}`, r.status === 0 && existsSync(jpg) && statSync(jpg).size > 1000,
        existsSync(jpg) ? `${statSync(jpg).size} bytes` : r.stderr.slice(0, 150));
    } catch (e) {
      record(`生成+探测 ${s.id}`, false, String(e.message ?? e));
    }
  }
  // PNG 缩略图（Eagle 预览常用格式）
  try {
    const png = join(MEDIA, 'thumb.png');
    const r = run(FFMPEG, ['-hide_banner', '-v', 'error', '-y', '-ss', '1', '-i', join(MEDIA, 'h264.mp4'), '-frames:v', '1', png]);
    record('缩略图 PNG', r.status === 0 && existsSync(png) && statSync(png).size > 1000, `${statSync(png).size} bytes`);
  } catch (e) { record('缩略图 PNG', false, String(e.message ?? e)); }

  // 3. 音频样本
  for (const s of AUDIO_SAMPLES) {
    try {
      const out = join(MEDIA, s.file);
      const r = run(FFMPEG, ['-hide_banner', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-c:a', s.acodec, out]);
      if (r.status !== 0) throw new Error(r.stderr.slice(0, 300));
      const info = ffprobeJson(out);
      const a = info.streams.find((x) => x.codec_type === 'audio');
      record(`生成+探测 ${s.id}`, a?.codec_name === s.expectA && parseFloat(info.format.duration) >= 2.5,
        `a=${a?.codec_name} dur=${parseFloat(info.format.duration).toFixed(2)}s`);
    } catch (e) { record(`生成+探测 ${s.id}`, false, String(e.message ?? e)); }
  }

  // 4. 转码 + 滤镜链
  try {
    const out = join(MEDIA, 'transcode_360p.mp4');
    const r = run(FFMPEG, ['-hide_banner', '-v', 'error', '-y', '-i', join(MEDIA, 'h264.mp4'),
      '-vf', 'scale=640:360', '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'copy', out]);
    const info = r.status === 0 ? ffprobeJson(out) : null;
    const v = info?.streams.find((x) => x.codec_type === 'video');
    record('转码+scale 滤镜', v?.width === 640 && v?.height === 360, `输出 ${v?.width}x${v?.height}`);
  } catch (e) { record('转码+scale 滤镜', false, String(e.message ?? e)); }

  // 5. 编解码器与硬件加速覆盖（仅验证编译包含，不实际调用硬件）
  const decoders = run(FFMPEG, ['-hide_banner', '-decoders']).stdout;
  const encoders = run(FFMPEG, ['-hide_banner', '-encoders']).stdout;
  for (const d of ['h264', 'hevc', 'av1', 'vp9', 'vvc']) {
    record(`解码器 ${d}`, new RegExp(`\\s${d}\\s`).test(decoders));
  }
  for (const e of ['libx264', 'libx265', 'libsvtav1', 'libvpx-vp9', 'aac', 'libmp3lame', 'libopus']) {
    record(`编码器 ${e}`, new RegExp(`\\s${e}\\s`).test(encoders));
  }
  for (const hw of ['h264_nvenc', 'hevc_nvenc', 'h264_amf', 'h264_qsv']) {
    record(`硬件编码器 ${hw}（编译包含）`, new RegExp(`\\s${hw}\\s`).test(encoders));
  }

  // 6. 快速编码基准（写入 note/report/perf）
  const bench = [];
  const benchCases = [
    { name: '1080p libx264 veryfast', size: '1920x1080', enc: 'libx264', opts: ['-preset', 'veryfast'] },
    { name: '720p libx265 ultrafast', size: '1280x720', enc: 'libx265', opts: ['-preset', 'ultrafast'] },
  ];
  for (const b of benchCases) {
    const out = join(MEDIA, `bench_${b.enc}.mp4`);
    const t0 = performance.now();
    const r = run(FFMPEG, ['-hide_banner', '-v', 'error', '-y',
      '-f', 'lavfi', '-i', `testsrc2=size=${b.size}:rate=30:duration=3`,
      '-c:v', b.enc, ...b.opts, '-pix_fmt', 'yuv420p', '-an', out]);
    const wall = (performance.now() - t0) / 1000;
    const ok = r.status === 0;
    bench.push({ ...b, wall: wall.toFixed(2), fps: ok ? (90 / wall).toFixed(1) : '-', ok });
    record(`基准 ${b.name}`, ok, `${wall.toFixed(2)}s / ${(90 / wall).toFixed(1)} fps（90 帧）`);
  }

  // ---------- 报告 ----------
  const passed = results.filter((r) => r.ok).length;
  const failed = results.length - passed;
  const date = new Date().toISOString().slice(0, 10);
  const cpu = os.cpus()[0]?.model ?? 'unknown';
  const reportDir = join(ROOT, 'note', 'report');
  mkdirSync(reportDir, { recursive: true });
  mkdirSync(join(reportDir, 'perf'), { recursive: true });
  const lines = [
    `# 冒烟测试报告：FFmpeg 依赖插件 ${manifest.version}`, '',
    `- 日期：${date}`,
    `- FFmpeg：${verLine.trim()}`,
    `- 平台：Windows x64（${os.release()}）`,
    `- CPU：${cpu}`,
    `- 结果：**${passed} 通过 / ${failed} 失败**（共 ${results.length} 项）`, '',
    '| 测试项 | 结果 | 详情 |', '|---|---|---|',
    ...results.map((r) => `| ${r.name} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.detail.replace(/\|/g, '\\|')} |`), '',
    '测试媒体由 ffmpeg testsrc2/sine 源自动生成，测试完成后已清理。', '',
  ];
  writeFileSync(join(reportDir, `smoke-test-${manifest.version}.md`), lines.join('\n'));
  const perfLines = [
    `# 编码基准：FFmpeg ${binVersion}（gyan.dev full build）`, '',
    `- 日期：${date}`, `- CPU：${cpu}`,
    `- 方法：testsrc2 生成 3 秒 30fps 视频，编码 90 帧，计时含进程启动开销`, '',
    '| 用例 | 耗时 (s) | 帧率 (fps) |', '|---|---|---|',
    ...bench.map((b) => `| ${b.name} | ${b.wall} | ${b.fps} |`), '',
  ];
  writeFileSync(join(reportDir, 'perf', `ffmpeg-${binVersion}-encode-bench.md`), perfLines.join('\n'));

  // ---------- 清理 ----------
  if (!KEEP_MEDIA) rmSync(MEDIA, { recursive: true, force: true });
  console.log(`\n合计：${passed} 通过 / ${failed} 失败。报告：note/report/smoke-test-${manifest.version}.md`);
  process.exit(failed > 0 ? 1 : 0);
}

main();
#!/usr/bin/env node
/**
 * Eagle FFmpeg 依赖插件（Windows x64）更新与打包脚本
 *
 * 流程：获取目标版本 → 下载 gyan.dev full build → sha256 校验 → 解压
 *       → 组装插件目录（src + 二进制 + 许可证）→ 同步 manifest 版本 → 打包 zip
 *
 * 用法：
 *   node scripts/update.mjs                  更新到 gyan.dev 最新 release
 *   node scripts/update.mjs --version 9.1    指定 FFmpeg 版本
 *   node scripts/update.mjs --skip-download  复用本地缓存（仍校验 sha256）
 *   node scripts/update.mjs --stage-only     仅组装插件目录，不打包
 *
 * 依赖：Node >= 18；Bandizip（bz.exe）或 7-Zip（7z.exe）用于解压与打包。
 * 产物：dist/eagle-ffmpeg-win-x64-<插件版本>.zip 及同名 .sha256 文件。
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, copyFileSync, cpSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const BUILD = join(ROOT, 'build');
const CACHE = join(BUILD, 'cache');
const STAGING = join(BUILD, 'staging');
const DIST = join(ROOT, 'dist');
const PLUGIN_DIR_NAME = 'eagle-ffmpeg-win-x64';
const GYAN_BASE = 'https://www.gyan.dev/ffmpeg/builds/';

// ---------- 参数解析 ----------
const argv = process.argv.slice(2);
function flag(name) { return argv.includes(name); }
function opt(name) {
  const i = argv.indexOf(name);
  if (i === -1 || i + 1 >= argv.length) return null;
  return argv[i + 1];
}
const targetVersionArg = opt('--version');
const skipDownload = flag('--skip-download');
const stageOnly = flag('--stage-only');

// ---------- 通用工具 ----------
function log(msg) { console.log(`[update] ${msg}`); }
function fail(msg) { console.error(`[update] 错误：${msg}`); process.exit(1); }

async function fetchText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'follow' });
  if (!res.ok) fail(`获取 ${url} 失败：HTTP ${res.status}`);
  return (await res.text()).trim();
}

async function download(url, dest) {
  log(`下载 ${url}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(15 * 60 * 1000), redirect: 'follow' });
  if (!res.ok) fail(`下载失败：HTTP ${res.status}`);
  mkdirSync(dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
  log(`已保存 ${dest}（${(statSync(dest).size / 1048576).toFixed(1)} MB）`);
}

async function sha256File(path) {
  const h = createHash('sha256');
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest('hex');
}

function findArchiveTool() {
  const candidates = [
    process.env.BANDIZIP_PATH,
    'C:\\Program Files\\Bandizip\\bz.exe',
    'F:\\Program Files\\Bandizip\\bz.exe',
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Bandizip', 'bz.exe'),
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return { type: 'bandizip', exe: p };
  const sevenZip = [
    process.env.SEVENZIP_PATH,
    'C:\\Program Files\\7-Zip\\7z.exe',
    'F:\\Program Files\\7-Zip\\7z.exe',
  ].filter(Boolean);
  for (const p of sevenZip) if (existsSync(p)) return { type: '7zip', exe: p };
  fail('未找到 Bandizip（bz.exe）或 7-Zip（7z.exe）。请安装其一，或通过环境变量 BANDIZIP_PATH / SEVENZIP_PATH 指定路径。');
}

function run(exe, args, opts = {}) {
  const r = spawnSync(exe, args, { windowsHide: true, stdio: 'inherit', ...opts });
  if (r.status !== 0) fail(`命令失败（退出码 ${r.status}）：${exe} ${args.join(' ')}`);
}

function findFileRecursive(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFileRecursive(p, name);
      if (found) return found;
    } else if (entry.name.toLowerCase() === name.toLowerCase()) {
      return p;
    }
  }
  return null;
}

function ffmpegVersionOf(exe) {
  const r = spawnSync(exe, ['-version'], { windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) fail(`无法执行 ${exe} -version`);
  const m = (r.stdout ?? '').match(/ffmpeg version (\d+\.\d+(?:\.\d+)?)/);
  if (!m) fail(`无法解析版本号：${(r.stdout ?? '').split('\n')[0]}`);
  return m[1];
}

// ---------- 主流程 ----------
async function main() {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(DIST, { recursive: true });

  // 1. 确定目标版本与下载地址
  const latest = await fetchText(GYAN_BASE + 'release-version');
  const target = targetVersionArg ?? latest;
  log(`gyan.dev 最新 release：${latest}；目标版本：${target}`);
  const archiveName = target === latest
    ? 'ffmpeg-release-full.7z'
    : `ffmpeg-${target}-full_build.7z`;
  const archiveUrl = GYAN_BASE + archiveName;
  const expectedSha = (await fetchText(archiveUrl + '.sha256')).split(/\s+/)[0].toLowerCase();
  const archivePath = join(CACHE, archiveName);

  // 2. 下载（可复用缓存）并校验
  if (skipDownload && existsSync(archivePath)) {
    log(`复用缓存 ${archivePath}`);
  } else {
    await download(archiveUrl, archivePath);
  }
  const actualSha = await sha256File(archivePath);
  if (actualSha !== expectedSha) fail(`sha256 校验失败：期望 ${expectedSha}，实际 ${actualSha}`);
  log(`sha256 校验通过：${actualSha}`);

  // 3. 解压
  const tool = findArchiveTool();
  const extractDir = join(BUILD, `ffmpeg-${target}`);
  rmSync(extractDir, { recursive: true, force: true });
  mkdirSync(extractDir, { recursive: true });
  log(`解压（${tool.type}）→ ${extractDir}`);
  if (tool.type === 'bandizip') run(tool.exe, ['x', '-y', `-o:${extractDir}`, archivePath]);
  else run(tool.exe, ['x', '-y', `-o${extractDir}`, archivePath]);

  const ffmpegExe = findFileRecursive(extractDir, 'ffmpeg.exe');
  const ffprobeExe = findFileRecursive(extractDir, 'ffprobe.exe');
  if (!ffmpegExe || !ffprobeExe) fail('解压结果中未找到 ffmpeg.exe / ffprobe.exe');
  const binVersion = ffmpegVersionOf(ffmpegExe);
  const binMajorMinor = binVersion.split('.').slice(0, 2).join('.');
  if (binMajorMinor !== target.split('.').slice(0, 2).join('.')) {
    fail(`二进制版本 ${binVersion} 与目标 ${target} 不一致`);
  }
  log(`二进制版本确认：${binVersion}`);

  // 4. 组装插件目录
  const pluginDir = join(STAGING, PLUGIN_DIR_NAME);
  rmSync(STAGING, { recursive: true, force: true });
  mkdirSync(pluginDir, { recursive: true });
  cpSync(SRC, pluginDir, { recursive: true });
  copyFileSync(ffmpegExe, join(pluginDir, 'ffmpeg.exe'));
  copyFileSync(ffprobeExe, join(pluginDir, 'ffprobe.exe'));
  // 许可证与构建信息（GPLv3 合规：随包分发许可证文本与来源说明）
  // gyan 布局：归档根目录含 LICENSE/README.txt，exe 位于 bin/ 子目录；两处都查找
  const extractRoot = dirname(ffmpegExe);
  for (const base of [extractRoot, dirname(extractRoot)]) {
    for (const name of ['licenses', 'README.txt', 'LICENSE.txt', 'LICENSE']) {
      const p = join(base, name);
      if (existsSync(p) && !existsSync(join(pluginDir, name))) {
        cpSync(p, join(pluginDir, name), { recursive: true });
      }
    }
  }
  log(`插件目录组装完成：${pluginDir}`);

  // 5. 同步 manifest 版本号（插件版本 = FFmpeg major.minor.0）
  const [major, minor] = binMajorMinor.split('.');
  const pluginVersion = `${major}.${minor}.0`;
  const manifestPath = join(SRC, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.version !== pluginVersion) {
    manifest.version = pluginVersion;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 4) + '\n');
    copyFileSync(manifestPath, join(pluginDir, 'manifest.json'));
    log(`src/manifest.json 版本已同步为 ${pluginVersion}（需提交到 git）`);
  } else {
    log(`manifest 版本一致：${pluginVersion}`);
  }

  if (stageOnly) {
    log('--stage-only：跳过打包');
    return;
  }

  // 6. 打包 zip（根目录为 eagle-ffmpeg-win-x64/）
  const zipName = `${PLUGIN_DIR_NAME}-${pluginVersion}.zip`;
  const zipPath = join(DIST, zipName);
  rmSync(zipPath, { force: true });
  log(`打包 → ${zipPath}`);
  if (tool.type === 'bandizip') {
    // bz c 的输出路径直接作为归档参数（-o: 仅对解压生效）
    run(tool.exe, ['c', '-fmt:zip', '-l:5', '-y', zipPath, PLUGIN_DIR_NAME], { cwd: STAGING });
  } else {
    run(tool.exe, ['a', '-tzip', '-mx=5', zipPath, PLUGIN_DIR_NAME], { cwd: STAGING });
  }
  if (!existsSync(zipPath)) fail(`打包产物不存在：${zipPath}`);

  // 7. 产物校验与摘要
  const zipSha = await sha256File(zipPath);
  writeFileSync(zipPath + '.sha256', `${zipSha}  ${zipName}\n`);
  const sizeMB = (statSync(zipPath).size / 1048576).toFixed(1);
  log('----------------------------------------');
  log(`FFmpeg 版本   ：${binVersion}`);
  log(`插件版本      ：${pluginVersion}`);
  log(`产物          ：${zipPath}（${sizeMB} MB）`);
  log(`产物 sha256   ：${zipSha}`);
  log('----------------------------------------');
}

main().catch((e) => fail(e?.stack ?? String(e)));
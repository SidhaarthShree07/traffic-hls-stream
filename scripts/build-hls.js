/* Build script to generate HLS segments during Vercel build.
 * Requires: ffmpeg-static (bundled binary in node_modules)
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function rimraf(patternDir, pattern) {
  if (!fs.existsSync(patternDir)) return;
  const re = new RegExp(pattern);
  for (const f of fs.readdirSync(patternDir)) {
    if (re.test(f)) {
      try { fs.unlinkSync(path.join(patternDir, f)); } catch {}
    }
  }
}

(async () => {
  const ffmpegPath = (() => {
    try { return require('ffmpeg-static'); } catch (e) {
      console.error('ffmpeg-static is not installed. Install it as a dependency.');
      process.exit(1);
    }
  })();

  const cwd = process.cwd();
  const input = path.join(cwd, 'vehicles.mp4');
  const outDir = path.join(cwd, 'public', 'hls');

  if (!fs.existsSync(input)) {
    console.error('ERROR: vehicles.mp4 not found at project root. Commit it, or upload it, before deploying.');
    process.exit(1);
  }

  ensureDir(outDir);
  // Clean previous segments
  rimraf(outDir, /^seg\d+\.m2ts$/);
  try { fs.unlinkSync(path.join(outDir, 'base.m3u8')); } catch {}

  const segTemplate = path.join(outDir, 'seg%03d.m2ts');
  const m3u8Path = path.join(outDir, 'base.m3u8');

  const args = [
    '-y', '-i', input,
    '-c:v', 'h264', '-preset', 'veryfast', '-profile:v', 'baseline', '-level', '3.0',
    '-c:a', 'aac', '-ar', '44100', '-ac', '2',
    '-f', 'hls', '-hls_time', '4', '-hls_list_size', '0',
    '-hls_segment_filename', segTemplate,
    m3u8Path,
  ];

  console.log('Generating HLS segments with ffmpeg...');
  const proc = spawnSync(ffmpegPath, args, { stdio: 'inherit' });
  if (proc.status !== 0) {
    console.error('ffmpeg failed with code:', proc.status);
    process.exit(proc.status || 1);
  }

  // Validate output
  const files = fs.readdirSync(outDir).filter(f => /^seg\d+\.(m2ts|ts)$/.test(f));
  if (!files.length) {
    // Don't fail build; log directory contents for debugging
    const listing = fs.readdirSync(outDir);
    console.warn('Warning: No segments matched segNNN.(m2ts|ts) in public/hls. Directory listing:', listing);
  } else {
    console.log(`HLS segments generated: ${files.length} files in public/hls`);
  }
})();

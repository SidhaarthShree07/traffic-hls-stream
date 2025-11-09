const fs = require('fs');
const path = require('path');

// Config: segment duration (seconds) and playlist window (number of segments)
const DEFAULT_SEG_DURATION = 4; // seconds per segment produced by ffmpeg
// We'll compute an adaptive window later to ensure continuity.

module.exports = (req, res) => {
  // CORS open
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length');
  if (req.method === 'OPTIONS') return res.end();

  const hlsDir = path.join(process.cwd(), 'public', 'hls');

  // Read segment files
  let files;
  let segMeta = []; // {file, duration}
  try {
    // Prefer .m2ts, but also support .ts if present
    const all = fs.readdirSync(hlsDir);
    const m2ts = all.filter(f => /^seg\d+\.m2ts$/i.test(f));
    const ts = all.filter(f => /^seg\d+\.ts$/i.test(f));
    files = (m2ts.length ? m2ts : ts)
      .sort((a,b) => parseInt(a.match(/\d+/)[0],10) - parseInt(b.match(/\d+/)[0],10));
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain');
    res.end('HLS segments not found. Generate segments into public/hls (seg%03d.ts).');
    return;
  }

  let count = files.length;
  let avgDur = DEFAULT_SEG_DURATION;
  // Attempt to parse base.m3u8 for exact durations
  const m3u8Path = path.join(hlsDir, 'base.m3u8');
  if (fs.existsSync(m3u8Path)) {
    const txt = fs.readFileSync(m3u8Path, 'utf8');
    const lines = txt.split(/\r?\n/);
    let lastDur = null;
    for (const line of lines) {
      if (line.startsWith('#EXTINF:')) {
        lastDur = parseFloat(line.substring('#EXTINF:'.length));
      } else if (line && !line.startsWith('#')) {
        const fname = line.replace(/^\.\/?/, '');
        if (/^seg\d+\.(m2ts|ts)$/i.test(fname)) {
          segMeta.push({ file: fname, duration: isFinite(lastDur) ? lastDur : DEFAULT_SEG_DURATION });
        }
        lastDur = null;
      }
    }
    if (!count && segMeta.length) {
      files = segMeta.map(s => s.file);
      count = files.length;
    }
    if (segMeta.length) {
      const total = segMeta.reduce((a,b)=>a + (b.duration||DEFAULT_SEG_DURATION), 0);
      avgDur = Math.max(1, total / segMeta.length);
    }
  }
  if (!count) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain');
    res.end('No HLS segments found in public/hls');
    return;
  }

  // Compute a rolling media sequence based on current time
  const now = Math.floor(Date.now() / 1000);
  const seq = Math.floor(now / avgDur); // advance ~1 per segment on average

  // Build a sliding window playlist, mapping sequence index to segment filename by modulo
  const targetDuration = Math.ceil(avgDur + 1); // safe target duration per HLS spec
  const lines = [];
  lines.push('#EXTM3U');
  lines.push('#EXT-X-VERSION:3');
  lines.push('#EXT-X-INDEPENDENT-SEGMENTS');
  lines.push(`#EXT-X-TARGETDURATION:${targetDuration}`);
  lines.push(`#EXT-X-MEDIA-SEQUENCE:${seq}`);
  // Live-like playlist (no ENDLIST)
  // Adaptive window: large enough to prevent gaps between reloads
  const WINDOW = Math.max(30, count * 10);
  for (let i = 0; i < WINDOW; i++) {
    const seqNum = seq + i;
    const fileIdx = seqNum % count; // loop through available segments
    const fname = files[fileIdx];
    const dur = (segMeta[fileIdx]?.duration) || avgDur;
    // Insert DISCONTINUITY when wrapping back to the first segment
    if (fileIdx === 0 && i !== 0) {
      lines.push('#EXT-X-DISCONTINUITY');
    }
    lines.push(`#EXTINF:${dur.toFixed(3)},`);
    // Add a cache-busting query param tied to the absolute sequence number so players refetch
    lines.push(`/hls/${fname}?v=${seqNum}`);
  }

  const playlist = lines.join('\n') + '\n';
  const len = Buffer.byteLength(playlist);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.setHeader('Content-Disposition', 'inline; filename="live.m3u8"');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Content-Length', len);
  if (req.method === 'HEAD') {
    return res.end();
  }
  res.end(playlist);
};

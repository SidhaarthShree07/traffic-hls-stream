# Vercel Looping Video Stream

This project provides a video stream endpoint that continuously loops `vehicles.mp4`, making it behave like a camera feed or live stream source.

## Endpoints

### `/api/stream` — Raw Video Stream (Recommended)
Serves `vehicles.mp4` as a continuous looping video stream. Use this URL directly in:
- Streaming software (OBS, vMix, etc.)
- Video players (VLC, ffplay, etc.)
- Other streaming services that accept video URLs
- HTML video elements as a source

Example usage:
```html
<video src="https://your-deployment.vercel.app/api/stream" autoplay muted loop></video>
```

Or in OBS: Add "Media Source" → "URL" → `https://your-deployment.vercel.app/api/stream`

### HLS Shareable URL (with .m3u8 extension)
Some tools detect HLS only by file extension, so you can also use:
- Playlist: `https://your-deployment.vercel.app/live.m3u8` (rewrites to `/api/hls`)
Use this URL in smart thumbnail tools, players, or `<video>` (with hls.js on non-Safari).

### `/` — Simple Web Player
Visit the root URL to see the video playing in a web page (uses the `/api/stream` endpoint).

## Files
- `api/stream.js` — Serverless endpoint that streams `vehicles.mp4` continuously
- `index.html` — Simple web player page

## Setup

1. **Add your video file** to the project root as `vehicles.mp4`
   - Location: `d:\Stream\vehicles.mp4`

2. **Test locally:**

```powershell
npx vercel dev
```

Then access:
- Stream endpoint: http://localhost:3000/api/stream
- Web player: http://localhost:3000

```

After deployment, your stream will be available at `https://your-deployment.vercel.app/api/stream`

## Using the Stream with External Tools

### OBS Studio
1. Add Source → Media Source
## Option A: HLS (recommended on Vercel)

HLS loops reliably without long-lived connections.

1) Generate HLS segments locally (requires ffmpeg):

```powershell
# Install ffmpeg if needed (winget on Windows 10/11)
winget install --id=Gyan.FFmpeg -e -s winget

# From the repo root (D:\Stream)
mkdir public\hls -Force
ffmpeg -y -i vehicles.mp4 -c:v h264 -preset veryfast -profile:v baseline -level 3.0 -c:a aac -ar 44100 -ac 2 -f hls -hls_time 4 -hls_list_size 0 -hls_segment_filename public/hls/seg%03d.m2ts public/hls/base.m3u8
```

2) Start dev or deploy. The API `/api/hls` serves a rolling live playlist referencing the segments in `public/hls` and loops them forever.

3) Use in browser: open `/` (player uses hls.js) or embed `/api/hls` with any HLS player.

## Option B: Raw MP4
3. Input: `https://your-deployment.vercel.app/api/stream`
4. Check "Restart playback when source becomes active"

### VLC or ffplay
3. Input: `https://your-deployment.vercel.app/api/hls` (preferred) or `https://your-deployment.vercel.app/api/stream`
vlc https://your-deployment.vercel.app/api/stream
# or
ffplay https://your-deployment.vercel.app/api/stream
```
vlc https://your-deployment.vercel.app/api/hls
### Embedding in Your Website
ffplay https://your-deployment.vercel.app/api/hls
<video src="https://your-deployment.vercel.app/api/stream" autoplay muted loop></video>
```

## Important Notes
<!-- Use an HLS-capable player such as hls.js -->
<video id="v" autoplay muted playsinline controls></video>
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.7/dist/hls.min.js"></script>
<script>
  const v = document.getElementById('v');
  const src = 'https://your-deployment.vercel.app/api/hls';
  if (v.canPlayType('application/vnd.apple.mpegurl')) {
    v.src = src; v.play();
  } else if (Hls.isSupported()) {
    const hls = new Hls(); hls.loadSource(src); hls.attachMedia(v); hls.on(Hls.Events.MANIFEST_PARSED, ()=>v.play());
  } else { v.src = src; v.play(); }
 </script>
- The video automatically restarts every ~21 seconds (video duration) without client interaction
- This behaves like a true live camera feed - the stream never stops
- **Range requests** (seeking) are still supported for browser buffering, but will serve finite chunks
- **Non-range requests** get the infinite looping stream
- Vercel serverless functions have execution time limits (~10 seconds by default). The stream will work but may be interrupted. For production 24/7 streaming, consider:
  - Upgrading to Vercel Pro (60s timeout)
  - Using a dedicated streaming service
  - Implementing HLS/DASH segmentation
- The stream endpoint works well for: testing, embedding in websites, feeding to streaming software like OBS

## Troubleshooting

**If the stream stops after a few seconds:**
- This is due to Vercel's serverless function timeout (10s on free plan)
- Solution: Upgrade to Vercel Pro for 60s timeout, or use a dedicated Node.js server for unlimited streaming

**For embedding/OBS:**
- Simply use the URL `https://your-deployment.vercel.app/api/stream`
- No need to enable loop settings - the stream itself is infinite


const fs = require('fs');
const path = require('path');

module.exports = (req, res) => {
  // Use vehicles.mp4 located in the repository root (project root), as requested.
  const videoPath = path.join(process.cwd(), 'vehicles.mp4');

  if (!fs.existsSync(videoPath)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain');
    res.end('video not found. Place your file at the project root as vehicles.mp4');
    return;
  }

  res.setHeader('Content-Type', 'video/mp4');
  // We'll stream chunked and keep the connection open so the client can receive repeated passes
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

  let aborted = false;
  req.on('close', () => { aborted = true; });

  function streamOnce() {
    if (aborted) return;
    const stream = fs.createReadStream(videoPath);

    stream.on('error', (err) => {
      console.error('Stream error:', err);
      try { res.end(); } catch (e) {}
    });

    stream.on('end', () => {
      if (aborted) return;
      // restart immediately on end (append another pass to the same response)
      setImmediate(() => { if (!aborted) streamOnce(); });
    });

    // pipe without ending the response so subsequent streams append
    stream.pipe(res, { end: false });
  }

  streamOnce();
};

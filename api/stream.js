const fs = require('fs');
const path = require('path');

module.exports = (req, res) => {
  const videoPath = path.join(process.cwd(), 'vehicles.mp4');

  if (!fs.existsSync(videoPath)) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain');
    res.end('vehicles.mp4 not found in project root');
    return;
  }

  // Set CORS headers to allow public access from any origin
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type, Accept');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
  
  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    res.statusCode = 200;
    res.end();
    return;
  }

  const stat = fs.statSync(videoPath);
  const fileSize = stat.size;

  // Handle HEAD requests (streaming apps often check with HEAD first)
  if (req.method === 'HEAD') {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', fileSize);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end();
    return;
  }

  // Check for Range header (seeking/partial content)
  const range = req.headers.range;

  if (range) {
    // Handle Range requests for seeking
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunksize = (end - start) + 1;

    res.statusCode = 206; // Partial Content
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', chunksize);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'inline; filename="stream.mp4"');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = fs.createReadStream(videoPath, { start, end });
    stream.on('error', (err) => {
      console.error('Stream error:', err);
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
    stream.pipe(res);
  } else {
    // Infinite looping stream - continuously serve the video
    res.statusCode = 200;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline; filename="stream.mp4"');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Connection', 'keep-alive');
    // Don't set Content-Length - this is an infinite stream

    let aborted = false;
    
    req.on('close', () => { 
      aborted = true;
      console.log('Client disconnected');
    });
    
    req.on('aborted', () => { 
      aborted = true;
      console.log('Request aborted');
    });

    // Function to stream the video once
    function streamVideo() {
      if (aborted) return;

      console.log('Starting video stream loop...');
      const stream = fs.createReadStream(videoPath);
      
      stream.on('error', (err) => {
        console.error('Stream error:', err);
        if (!aborted) {
          try { res.end(); } catch (e) {}
        }
      });
      
      stream.on('end', () => {
        if (aborted) return;
        console.log('Video ended, restarting immediately...');
        // Immediately restart the stream without delay
        setImmediate(streamVideo);
      });
      
      // Pipe video data to response without ending the response
      // This allows us to append the next loop
      stream.pipe(res, { end: false });
    }

    // Start the infinite loop
    streamVideo();
  }
};


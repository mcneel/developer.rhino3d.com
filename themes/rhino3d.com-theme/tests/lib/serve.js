// Minimal static server that acts like the S3 website bucket: case-sensitive, folder → index.html.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { walk } = require('./util');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.eot': 'application/vnd.ms-fontobject',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.pdf': 'application/pdf', '.wasm': 'application/wasm',
};

// First frame of a GIF, so animated GIFs look the same in every screenshot. Returns the input if it cannot parse it.
function firstFrameGif(buf) {
  try {
    if (buf.toString('latin1', 0, 3) !== 'GIF') return buf;
    const skipBlocks = (p) => { while (buf[p] !== 0) p += buf[p] + 1; return p + 1; };
    let p = 13;
    if (buf[10] & 0x80) p += 3 * (1 << ((buf[10] & 7) + 1));
    while (p < buf.length) {
      if (buf[p] === 0x21) p = skipBlocks(p + 2); // extension
      else if (buf[p] === 0x2c) { // image descriptor: keep it and its data, then end the file
        const flags = buf[p + 9];
        p += 10;
        if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
        p = skipBlocks(p + 1);
        return p <= buf.length ? Buffer.concat([buf.subarray(0, p), Buffer.from([0x3b])]) : buf;
      } else return buf;
    }
  } catch { /* fall through */ }
  return buf;
}

// SVG with its CSS and SMIL animations turned off, so it shows the same frame in every screenshot.
function stillSvg(buf) {
  const s = buf.toString('utf8');
  if (!/@keyframes|<animate|<set\b/.test(s)) return buf;
  const out = s
    .replace(/<(animate|animateTransform|animateMotion|set)\b[^>]*?(\/>|>[\s\S]*?<\/\1>)/g, '')
    .replace(/<svg\b[^>]*>/, (tag) => `${tag}<style>*{animation:none!important;transition:none!important}</style>`);
  return Buffer.from(out);
}

// Starts a server on 127.0.0.1:port; resolves with the http.Server.
function serve(root, port) {
  const files = new Set(walk(root));
  const stills = new Map(); // frozen GIF/SVG bodies, by file
  const notFound = ['404.html', 'en/404/index.html'].find((f) => files.has(f));

  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { p = '/'; }
    let rel = p.replace(/^\/+/, '');
    if (rel.split('/').includes('..')) rel = '';
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    else if (!files.has(rel) && files.has(`${rel}/index.html`)) {
      res.writeHead(301, { Location: `${p}/` });
      return res.end();
    }
    const found = files.has(rel);
    const file = found ? rel : notFound;
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(found ? 200 : 404, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    const still = found && (/\.gif$/i.test(file) ? firstFrameGif : /\.svg$/i.test(file) ? stillSvg : null);
    if (still) {
      if (!stills.has(file)) stills.set(file, still(fs.readFileSync(path.join(root, file))));
      return res.end(stills.get(file));
    }
    fs.createReadStream(path.join(root, file)).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { serve };

/* The site served here, for the recorder and the checks: node tools/home-captures/serve.mjs [port, 8765]
 * With Range requests, as the published site has: without them (python3 -m http.server) a film cannot be taken up
 * where another left off, which is what the home page does at a change of theme. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), port = +process.argv[2] || 8765;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.json': 'application/json', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg' };
http.createServer((q, s) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(root)) return s.writeHead(403).end();
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) return s.writeHead(404).end();
  const n = fs.statSync(f).size, h = { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Accept-Ranges': 'bytes' }, m = /bytes=(\d*)-(\d*)/.exec(q.headers.range || '');
  if (m) { const a = m[1] ? +m[1] : n - +m[2], b = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1; s.writeHead(206, { ...h, 'Content-Range': `bytes ${a}-${b}/${n}`, 'Content-Length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(s); }
  s.writeHead(200, { ...h, 'Content-Length': n }); fs.createReadStream(f).pipe(s);
}).listen(port);
console.log('http://localhost:' + port + '/');

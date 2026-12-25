import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
const root = new URL('./docs/', import.meta.url);
const port = Number(process.env.PORT ?? 4328);
const server = createServer(async (req, res) => {
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(405);
      res.end();
      return;
    }
    const path = new URL(req.url, 'http://localhost').pathname;
    const url = new URL(path === '/' ? 'index.html' : '.' + path, root);
    const type = types[extname(url.pathname)];
    if (!url.href.startsWith(root.href) || !type) throw Error();
    const data = await readFile(url);
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss://0.peerjs.com; object-src 'none'; base-uri 'none'",
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404);
    res.end('Nicht gefunden');
  }
});
server.listen(port, '127.0.0.1', () =>
  console.log('LineRacer  →  http://127.0.0.1:' + server.address().port),
);

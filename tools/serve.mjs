// Kleiner Entwicklungs-Server ohne Abhängigkeiten – nur für lokale Tests.
// Standard: App im Wurzelverzeichnis (http://localhost:8080/), wie live auf
// https://stowmate.github.io/. Mit BASE=/stowmate liegt sie im Unterverzeichnis,
// damit sich die relativen Pfade mittesten lassen.
//
//   node tools/serve.mjs                  (Port 8080, Wurzel)
//   BASE=/stowmate node tools/serve.mjs   (Unterverzeichnis)
//   PORT=9000 node tools/serve.mjs
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const BASE = (process.env.BASE || '').replace(/\/+$/, '');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let p;
  try {
    p = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }
  if (BASE && (p === '/' || p === BASE)) {
    res.writeHead(302, { Location: BASE + '/' });
    return res.end();
  }
  if (!p.startsWith(BASE + '/')) {
    res.writeHead(404);
    return res.end('Not found');
  }
  p = p.slice(BASE.length);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`StowMate läuft auf http://localhost:${PORT}${BASE}/`);
});

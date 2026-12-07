// Kancil Cup — local play-test server (Node 22, standard library only).
// Serves game/ at http://localhost:8080 for desktop Chrome:
//
//   node serve.ts
//
// It serves static files only and never touches the network beyond localhost.

import { createServer } from 'node:http';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const PORT = 8080;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const target = resolve(join(root, normalize(path).replace(/^(\.\.[/\\])+/, '')));
  if (!target.startsWith(root)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  const file = target.endsWith('/') || lstatSyncSafe(target)?.isDirectory() ? join(target, 'index.html') : target;
  if (!existsSync(file) || !lstatSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'no-cache',
  });
  res.end(readFileSync(file));
});

function lstatSyncSafe(path: string) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

server.listen(PORT, () => {
  console.log(`Kancil Cup serving game/ at http://localhost:${PORT}`);
});

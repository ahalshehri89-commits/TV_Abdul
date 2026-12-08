#!/usr/bin/env node
/**
 * TV_Abdul media server: shares one folder with the TV's "My Files" screen over the home
 * network. Read-only, no dependencies.
 *
 *   node scripts/media-server/serve-folder.js "/Volumes/My Drive/Videos" [port]
 *
 * Then on the TV: My Files -> Add network folder -> the address printed below.
 *
 * Anyone on the same home network can read the shared folder while this runs, so share
 * only a folder you are happy to expose that way, and stop the server (Ctrl+C) when done.
 *
 * Endpoints
 *   GET /tvabdul/info                 { server: 'tvabdul-media', name, version }
 *   GET /tvabdul/list?path=<relative> { path, entries: [{ name, isDirectory, size }] }
 *   GET /files/<relative path>        the file, with byte-range support for seeking
 */
import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

export const SERVER_ID = 'tvabdul-media';
const DEFAULT_PORT = 8090;

const CONTENT_TYPES = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mov': 'video/quicktime',
  '.ts': 'video/mp2t',
  '.m2ts': 'video/mp2t',
  '.mpg': 'video/mpeg',
  '.mpeg': 'video/mpeg',
  '.wmv': 'video/x-ms-wmv',
  '.webm': 'video/webm',
  '.flv': 'video/x-flv',
  '.3gp': 'video/3gpp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.webp': 'image/webp',
  '.srt': 'text/plain; charset=utf-8'
};

/**
 * Resolve a path the TV asked for to a real path inside the shared folder, or null if it
 * would leave the folder (including through a symbolic link) or does not exist.
 */
export function resolveInside(root, relative) {
  const cleaned = String(relative || '').replace(/\\/g, '/');
  if (cleaned.split('/').some((part) => part === '..')) return null;
  const candidate = path.resolve(root, '.' + path.posix.sep + cleaned);
  let real;
  try {
    real = fs.realpathSync(candidate);
  } catch (e) {
    return null;
  }
  const rel = path.relative(root, real);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return real;
}

/** Parse a "bytes=start-end" header against a file size; null when absent or unusable. */
export function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start, end };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

export function createServer(root) {
  const realRoot = fs.realpathSync(root);
  const name = path.basename(realRoot);

  return http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Range');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'read-only' });

    const url = new URL(req.url, 'http://localhost');

    if (url.pathname === '/tvabdul/info') {
      return send(res, 200, { server: SERVER_ID, name, version: 1 });
    }

    if (url.pathname === '/tvabdul/list') {
      const relative = url.searchParams.get('path') || '';
      const dir = resolveInside(realRoot, relative);
      if (!dir || !fs.statSync(dir).isDirectory()) return send(res, 404, { error: 'not found' });
      const entries = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name.startsWith('.')) continue;
        const full = resolveInside(realRoot, path.posix.join(relative, entry.name));
        if (!full) continue;
        try {
          const stat = fs.statSync(full);
          entries.push({ name: entry.name, isDirectory: stat.isDirectory(), size: stat.isDirectory() ? 0 : stat.size });
        } catch (e) {}
      }
      return send(res, 200, { path: relative, entries });
    }

    if (url.pathname.startsWith('/files/')) {
      let relative;
      try {
        relative = decodeURIComponent(url.pathname.slice('/files/'.length));
      } catch (e) {
        return send(res, 400, { error: 'bad path' });
      }
      const file = resolveInside(realRoot, relative);
      if (!file) return send(res, 404, { error: 'not found' });
      const stat = fs.statSync(file);
      if (!stat.isFile()) return send(res, 404, { error: 'not found' });

      const type = CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
      const range = parseRange(req.headers.range, stat.size);
      const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
      if (range) {
        res.writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${range.start}-${range.end}/${stat.size}`,
          'Content-Length': range.end - range.start + 1
        });
        if (req.method === 'HEAD') return res.end();
        return fs.createReadStream(file, range).pipe(res);
      }
      res.writeHead(200, { ...headers, 'Content-Length': stat.size });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(file).pipe(res);
    }

    return send(res, 404, { error: 'not found' });
  });
}

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((item) => item && item.family === 'IPv4' && !item.internal)
    .map((item) => item.address);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , folder, portArg] = process.argv;
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    console.error('usage: serve-folder.js <folder to share> [port]');
    process.exit(1);
  }
  const port = Number(portArg) || DEFAULT_PORT;
  createServer(folder).listen(port, '0.0.0.0', () => {
    console.log(`Sharing (read-only): ${fs.realpathSync(folder)}`);
    lanAddresses().forEach((address) => console.log(`On the TV, add this network folder:  http://${address}:${port}`));
    console.log('Anyone on this home network can read the folder while this runs. Press Ctrl+C to stop.');
  });
}

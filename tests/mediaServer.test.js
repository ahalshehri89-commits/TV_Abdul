import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createServer, resolveInside, parseRange, SERVER_ID } from '../scripts/media-server/serve-folder.js';

let root;
let outside;
let server;
let base;

beforeAll(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tvabdul-share-')));
  outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tvabdul-private-')));
  fs.mkdirSync(path.join(root, 'Series', 'Season 1'), { recursive: true });
  fs.writeFileSync(path.join(root, 'Film one.mp4'), Buffer.from('0123456789'));
  fs.writeFileSync(path.join(root, 'Film one.srt'), '1\n00:00:01,000 --> 00:00:02,000\nHi\n');
  fs.writeFileSync(path.join(root, '.hidden'), 'x');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
  fs.symlinkSync(outside, path.join(root, 'escape'));
  server = createServer(root);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(() => {
  server.close();
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

describe('media server', () => {
  it('identifies itself', async () => {
    const info = await (await fetch(`${base}/tvabdul/info`)).json();
    expect(info.server).toBe(SERVER_ID);
    expect(info.name).toBe(path.basename(root));
  });

  it('lists a folder without hidden entries', async () => {
    const data = await (await fetch(`${base}/tvabdul/list?path=`)).json();
    const names = data.entries.map((e) => e.name).sort();
    expect(names).toContain('Film one.mp4');
    expect(names).toContain('Series');
    expect(names).not.toContain('.hidden');
    expect(data.entries.find((e) => e.name === 'Film one.mp4').size).toBe(10);
  });

  it('serves whole files and byte ranges for seeking', async () => {
    const whole = await fetch(`${base}/files/${encodeURIComponent('Film one.mp4')}`);
    expect(whole.status).toBe(200);
    expect(whole.headers.get('content-type')).toBe('video/mp4');
    expect(await whole.text()).toBe('0123456789');
    const part = await fetch(`${base}/files/${encodeURIComponent('Film one.mp4')}`, { headers: { Range: 'bytes=2-5' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(await part.text()).toBe('2345');
  });

  it('never serves anything outside the shared folder', async () => {
    expect((await fetch(`${base}/files/..%2F..%2Fetc%2Fpasswd`)).status).toBe(404);
    expect((await fetch(`${base}/tvabdul/list?path=..`)).status).toBe(404);
    expect((await fetch(`${base}/files/escape%2Fsecret.txt`)).status).toBe(404);
    expect(resolveInside(root, 'escape/secret.txt')).toBeNull();
    expect(resolveInside(root, '../x')).toBeNull();
    expect(resolveInside(root, 'Series/Season 1')).toBe(path.join(root, 'Series', 'Season 1'));
  });

  it('is read-only', async () => {
    expect((await fetch(`${base}/files/x`, { method: 'PUT', body: 'x' })).status).toBe(405);
    expect((await fetch(`${base}/files/x`, { method: 'DELETE' })).status).toBe(405);
  });

  it('parses range headers', () => {
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 });
    expect(parseRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 });
    expect(parseRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 });
    expect(parseRange('bytes=2000-', 1000)).toBeNull();
    expect(parseRange(undefined, 1000)).toBeNull();
  });
});

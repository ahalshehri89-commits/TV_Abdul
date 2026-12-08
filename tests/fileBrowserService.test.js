import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import {
  classifyFile,
  filterVisible,
  findSubtitlesFor,
  formatFileSize,
  naturalCompare,
  sortEntries,
  fileBrowserService,
  normalizeServerUrl,
  makeNetworkPath,
  parseNetworkPath,
  networkFileUrl
} from '../src/services/fileBrowserService.js';

const file = (name, extra = {}) => ({ name, path: `usb/${name}`, uri: `file:///usb/${name}`, isDirectory: false, size: 10, kind: classifyFile(name), ...extra });
const folder = (name) => ({ name, path: `usb/${name}`, uri: `file:///usb/${name}`, isDirectory: true, size: 0, kind: 'folder' });

describe('fileBrowserService helpers', () => {
  it('classifies files by extension, ignoring case', () => {
    expect(classifyFile('Film.MKV')).toBe('video');
    expect(classifyFile('clip.mp4')).toBe('video');
    expect(classifyFile('old.avi')).toBe('video');
    expect(classifyFile('photo.JPG')).toBe('image');
    expect(classifyFile('Film.srt')).toBe('subtitle');
    expect(classifyFile('notes.txt')).toBe('other');
    expect(classifyFile('noextension')).toBe('other');
  });

  it('sorts folders first and numbers naturally', () => {
    const sorted = sortEntries([file('Episode 10.mkv'), file('Episode 2.mkv'), folder('Zeta'), folder('alpha')]);
    expect(sorted.map((e) => e.name)).toEqual(['alpha', 'Zeta', 'Episode 2.mkv', 'Episode 10.mkv']);
    expect(naturalCompare('a2', 'a10')).toBeLessThan(0);
  });

  it('shows only folders, videos and images, and hides system entries', () => {
    const visible = filterVisible([
      folder('Movies'),
      folder('System Volume Information'),
      folder('.Trashes'),
      file('a.mkv'),
      file('a.srt'),
      file('pic.png'),
      file('readme.txt'),
      file('._a.mkv')
    ]);
    expect(visible.map((e) => e.name)).toEqual(['Movies', 'a.mkv', 'pic.png']);
  });

  it('matches subtitles to a video and prefers Arabic', () => {
    const siblings = [file('Film.en.srt'), file('Film.srt'), file('Film.ar.srt'), file('Film 2.srt'), file('Other.srt'), file('Film.mkv')];
    expect(findSubtitlesFor('Film.mkv', siblings).map((s) => s.name)).toEqual(['Film.ar.srt', 'Film.en.srt', 'Film.srt']);
    expect(findSubtitlesFor('Nothing.mkv', siblings)).toEqual([]);
  });

  it('formats file sizes', () => {
    expect(formatFileSize(0)).toBe('');
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(3.2 * 1024 ** 3)).toBe('3.2 GB');
  });
});

describe('fileBrowserService on the TV filesystem API', () => {
  afterEach(() => {
    delete global.window;
  });

  const makeFile = (name, isDirectory, children = [], bytes = []) => ({
    name,
    fullPath: `removable_sda1/${name}`,
    isDirectory,
    fileSize: bytes.length || 1234,
    toURI: () => `file:///opt/media/USBDriveA1/${name}`,
    listFiles: (ok) => ok(children),
    openStream: (mode, ok) => ok({ readBytes: (n) => bytes.slice(0, n), close: () => {} })
  });

  it('reports unavailable off the TV and lists no drives', async () => {
    expect(fileBrowserService.isAvailable()).toBe(false);
    expect(await fileBrowserService.listDrives()).toEqual([]);
    await expect(fileBrowserService.listAll('x')).rejects.toThrow();
  });

  it('lists only mounted removable drives', async () => {
    global.window = {
      tizen: {
        filesystem: {
          listStorages: (ok) =>
            ok([
              { label: 'internal0', type: 'INTERNAL', state: 'MOUNTED' },
              { label: 'removable_sda1', type: 'EXTERNAL', state: 'MOUNTED' },
              { label: 'removable_sdb1', type: 'EXTERNAL', state: 'REMOVED' }
            ])
        }
      }
    };
    expect(await fileBrowserService.listDrives()).toEqual([{ label: 'removable_sda1', name: 'USB 1', kind: 'usb' }]);
  });

  it('lists a folder and reads a subtitle file', async () => {
    const sub = makeFile('Film.srt', false, [], [72, 105]);
    const root = makeFile('', true, [makeFile('Film.mkv', false), makeFile('Shows', true), sub]);
    global.window = {
      tizen: { filesystem: { resolve: (path, ok) => ok(path.endsWith('Film.srt') ? sub : root) } }
    };
    const entries = await fileBrowserService.listAll('removable_sda1');
    expect(entries.map((e) => [e.name, e.kind])).toEqual([
      ['Shows', 'folder'],
      ['Film.mkv', 'video'],
      ['Film.srt', 'subtitle']
    ]);
    expect(entries[1].uri).toBe('file:///opt/media/USBDriveA1/Film.mkv');
    const bytes = await fileBrowserService.readBytes('removable_sda1/Film.srt');
    expect(Array.from(bytes)).toEqual([72, 105]);
  });

  it('turns a filesystem error into a rejected promise', async () => {
    global.window = { tizen: { filesystem: { resolve: (path, ok, fail) => fail({ message: 'NotFoundError' }) } } };
    await expect(fileBrowserService.listAll('gone')).rejects.toThrow('NotFoundError');
  });
});

describe('network folders', () => {
  let store;
  beforeEach(() => {
    store = {};
    global.localStorage = {
      getItem: (key) => (key in store ? store[key] : null),
      setItem: (key, value) => {
        store[key] = String(value);
      },
      removeItem: (key) => delete store[key]
    };
  });
  afterEach(() => {
    delete global.fetch;
    delete global.localStorage;
  });

  it('normalises typed addresses', () => {
    expect(normalizeServerUrl('192.168.1.20:8090')).toBe('http://192.168.1.20:8090');
    expect(normalizeServerUrl('http://192.168.1.20:8090/')).toBe('http://192.168.1.20:8090');
    expect(normalizeServerUrl('not an address')).toBeNull();
    expect(normalizeServerUrl('')).toBeNull();
  });

  it('builds and splits network paths and file addresses', () => {
    const p = makeNetworkPath('http://h:8090', 'Series/Season 1');
    expect(parseNetworkPath(p)).toEqual({ server: 'http://h:8090', relative: 'Series/Season 1' });
    expect(parseNetworkPath('removable_sda1/x')).toBeNull();
    expect(networkFileUrl('http://h:8090', 'Series/Ep #1.mkv')).toBe('http://h:8090/files/Series/Ep%20%231.mkv');
  });

  it('adds a folder only when a TV_Abdul media server answers', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ server: 'tvabdul-media', name: 'Videos' }) });
    expect(await fileBrowserService.addNetworkFolder('192.168.1.20:8090')).toEqual({ ok: true, folder: { url: 'http://192.168.1.20:8090', name: 'Videos' } });
    expect(fileBrowserService.getNetworkFolders()).toHaveLength(1);

    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ hello: 'world' }) });
    expect((await fileBrowserService.addNetworkFolder('192.168.1.30')).code).toBe('unreachable');
    global.fetch = vi.fn().mockRejectedValue(new Error('refused'));
    expect((await fileBrowserService.addNetworkFolder('192.168.1.40')).code).toBe('unreachable');
    expect((await fileBrowserService.addNetworkFolder('???')).code).toBe('invalid');
    expect(fileBrowserService.getNetworkFolders()).toHaveLength(1);

    fileBrowserService.removeNetworkFolder('http://192.168.1.20:8090');
    expect(fileBrowserService.getNetworkFolders()).toHaveLength(0);
  });

  it('lists network folders next to USB drives and browses them', async () => {
    store['freetv:network_folders'] = JSON.stringify([{ url: 'http://h:8090', name: 'Videos' }]);
    const drives = await fileBrowserService.listDrives();
    expect(drives).toEqual([{ label: 'net:http://h:8090|', name: 'Videos', kind: 'network', server: 'http://h:8090' }]);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ entries: [{ name: 'Film.mkv', isDirectory: false, size: 5 }, { name: 'Series', isDirectory: true, size: 0 }] })
    });
    const entries = await fileBrowserService.listAll('net:http://h:8090|Movies');
    expect(global.fetch.mock.calls[0][0]).toBe('http://h:8090/tvabdul/list?path=Movies');
    expect(entries.map((e) => [e.name, e.kind, e.path, e.uri])).toEqual([
      ['Series', 'folder', 'net:http://h:8090|Movies/Series', 'http://h:8090/files/Movies/Series'],
      ['Film.mkv', 'video', 'net:http://h:8090|Movies/Film.mkv', 'http://h:8090/files/Movies/Film.mkv']
    ]);
  });
});

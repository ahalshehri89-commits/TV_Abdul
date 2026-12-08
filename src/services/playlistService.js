/**
 * TV_Abdul: PlaylistService
 * Loads the user's own M3U / M3U8 channel playlists. Two instances exist:
 *   playlistService        - any number of playlists, merged into the Live TV guide
 *                            under "My Playlists" (managed in Settings)
 *   sportsPlaylistService  - one private sports-channels playlist, shown on the Sports
 *                            screen only and never merged into the guide
 * Each playlist is cached so its channels still appear when its address is unreachable.
 * Playlist addresses often carry account details, so they are never logged or shown in
 * error messages.
 */

import { storageService, STORAGE_KEYS } from './storageService.js';
import { kvStore } from './kvStore.js';
import { SPORTS_PLAYLIST_URL } from '../config.js';

const FETCH_TIMEOUT_MS = 20000;
const MAX_CHANNELS_PER_PLAYLIST = 5000;

function hashString(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function readAttribute(line, name) {
  const match = line.match(new RegExp(`${name}="([^"]*)"`, 'i'));
  return match ? match[1].trim() : '';
}

/**
 * Parse M3U text into guide channels. Entries with the same name become one channel with
 * several sources.
 * @param {string} text playlist contents
 * @param {string} sourceUrl the playlist address (used to build stable channel ids)
 * @returns {Array} channels
 */
export function parsePlaylist(text, sourceUrl, category = 'my_playlists') {
  const body = String(text || '').replace(/^﻿/, '');
  if (!/#EXTINF/i.test(body)) return [];

  const prefix = `pl-${hashString(sourceUrl)}`;
  const byName = new Map();
  let pending = null;

  body.split(/\r?\n/).forEach((rawLine) => {
    const line = rawLine.trim();
    if (!line) return;

    if (/^#EXTINF/i.test(line)) {
      // The display name follows the first comma that is not inside a quoted attribute.
      let commaIndex = -1;
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"') inQuotes = !inQuotes;
        else if (line[i] === ',' && !inQuotes) {
          commaIndex = i;
          break;
        }
      }
      const displayName = commaIndex >= 0 ? line.slice(commaIndex + 1).trim() : '';
      pending = {
        name: displayName || readAttribute(line, 'tvg-name') || 'Untitled',
        logo: readAttribute(line, 'tvg-logo') || null,
        group: readAttribute(line, 'group-title') || '',
        tvgId: readAttribute(line, 'tvg-id'),
        userAgent: undefined,
        referrer: undefined
      };
      return;
    }

    if (/^#EXTVLCOPT:/i.test(line) && pending) {
      const option = line.slice('#EXTVLCOPT:'.length);
      const [key, ...rest] = option.split('=');
      const value = rest.join('=').trim();
      if (/^http-user-agent$/i.test(key.trim())) pending.userAgent = value;
      if (/^http-referr?er$/i.test(key.trim())) pending.referrer = value;
      return;
    }

    if (line.startsWith('#')) return;

    if (pending && /^(https?|rtmp|rtsp):\/\//i.test(line)) {
      const key = pending.name.toLowerCase();
      const stream = { url: line, quality: 'HD', online: true, userAgent: pending.userAgent, referrer: pending.referrer };
      const existing = byName.get(key);
      if (existing) {
        if (!existing.streams.some((s) => s.url === line)) existing.streams.push(stream);
      } else if (byName.size < MAX_CHANNELS_PER_PLAYLIST) {
        byName.set(key, {
          id: `${prefix}-${hashString(key)}`,
          name: pending.name,
          logo: pending.logo,
          group: pending.group,
          tvgId: pending.tvgId || undefined,
          country: '',
          countryName: pending.group || (category === 'my_playlists' ? 'My Playlists' : 'Sports'),
          flag: '📋',
          categories: [category],
          bestQuality: 'HD',
          playlistUrl: sourceUrl,
          streams: [stream]
        });
      }
    }
    pending = null;
  });

  return [...byName.values()];
}

/**
 * True for a film or series episode in a provider playlist (Xtream-style "/movie/" and
 * "/series/" addresses, or a file ending such as .mkv); live channels are kept.
 */
export function isOnDemandEntry(channel) {
  return channel.streams.every((stream) => /\/(movie|series)\/|\.(mkv|mp4|avi)(\?|$)/i.test(stream.url));
}

/** The address with any account details removed, safe to show or log: "http://host/…" */
export function describePlaylistUrl(url) {
  const match = String(url || '').match(/^(https?):\/\/(?:[^@/]*@)?([^/:?#]+)/i);
  return match ? `${match[1]}://${match[2]}/…` : 'playlist';
}

export function isValidPlaylistUrl(url) {
  return /^https?:\/\/\S+$/i.test(String(url || '').trim());
}

async function fetchText(url) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
  try {
    const response = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    return await response.text();
  } catch (error) {
    if (error && error.name === 'AbortError') throw new Error('the address did not answer in time');
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class PlaylistService {
  /**
   * @param {{storageKey?: string, cachePrefix?: string, category?: string, builtInUrl?: string}} options
   *   builtInUrl: a playlist configured at build time; used only while none is saved on the TV
   */
  constructor({
    storageKey = STORAGE_KEYS.CUSTOM_PLAYLISTS,
    cachePrefix = 'playlist',
    category = 'my_playlists',
    builtInUrl = '',
    liveOnly = false
  } = {}) {
    this.liveOnly = liveOnly;
    this.storageKey = storageKey;
    this.cachePrefix = cachePrefix;
    this.category = category;
    this.builtInUrl = builtInUrl;
    this.catalog = null;
    this.channelsByUrl = new Map();
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(url, channels) {
    if (channels) this.channelsByUrl.set(url, channels);
    else this.channelsByUrl.delete(url);
    if (this.catalog) {
      if (channels) this.catalog.setPlaylistChannels(url, channels);
      else this.catalog.removePlaylistChannels(url);
    }
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {}
    });
  }

  /** Saved playlists, or the build-time one when nothing is saved. */
  getUrls() {
    const saved = storageService.getCustomPlaylists(this.storageKey);
    if (saved.length > 0 || !this.builtInUrl) return saved;
    return [this.builtInUrl];
  }

  isBuiltIn(url) {
    return Boolean(this.builtInUrl) && url === this.builtInUrl && !storageService.getCustomPlaylists(this.storageKey).includes(url);
  }

  /** All channels currently loaded, in playlist order. */
  getChannels() {
    return [...this.channelsByUrl.values()].flat();
  }

  /** The catalog service the channels are merged into (set once at start-up). */
  attach(catalog) {
    this.catalog = catalog;
  }

  /**
   * Download and parse one playlist.
   * @returns {Promise<Array>} its channels; rejects with a readable reason
   */
  async download(url) {
    const text = await fetchText(url);
    let channels = parsePlaylist(text, url, this.category);
    if (this.liveOnly) channels = channels.filter((ch) => !isOnDemandEntry(ch));
    if (channels.length === 0) throw new Error('no channels were found at that address (is it an M3U playlist?)');
    return channels;
  }

  /**
   * Add a playlist: it must download and contain channels before it is saved.
   * @returns {Promise<{ok: boolean, count?: number, error?: string}>}
   */
  async add(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!isValidPlaylistUrl(url)) return { ok: false, code: 'invalid', error: 'Enter a full address starting with http:// or https://' };
    if (storageService.getCustomPlaylists(this.storageKey).includes(url)) return { ok: false, code: 'duplicate', error: 'This playlist is already added.' };
    try {
      const channels = await this.download(url);
      storageService.addCustomPlaylist(url, this.storageKey);
      await kvStore.set(`${this.cachePrefix}:${url}`, channels);
      this.publish(url, channels);
      return { ok: true, count: channels.length };
    } catch (error) {
      const detail = (error && error.message) || 'unknown error';
      return { ok: false, code: 'failed', detail, error: `Could not load the playlist: ${detail}.` };
    }
  }

  async remove(url) {
    storageService.removeCustomPlaylist(url, this.storageKey);
    await kvStore.set(`${this.cachePrefix}:${url}`, null);
    this.publish(url, null);
    // Removing the saved playlist falls back to the build-time one, if any.
    if (this.builtInUrl && this.getUrls().includes(this.builtInUrl) && !this.channelsByUrl.has(this.builtInUrl)) {
      await this.loadAll();
    }
  }

  /**
   * Single-playlist mode: make `rawUrl` the only playlist. The previous one is kept
   * if the new one cannot be loaded.
   * @returns {Promise<{ok: boolean, count?: number, error?: string}>}
   */
  async replace(rawUrl) {
    const url = String(rawUrl || '').trim();
    const previous = storageService.getCustomPlaylists(this.storageKey);
    if (previous.includes(url)) {
      const [result] = await this.loadAll();
      return result && !result.stale ? { ok: true, count: result.count } : { ok: false, error: `Could not load the playlist: ${result ? result.error : 'unknown error'}.` };
    }
    const result = await this.add(url);
    if (!result.ok) return result;
    for (const old of previous) await this.remove(old);
    if (this.builtInUrl && this.builtInUrl !== url) this.publish(this.builtInUrl, null);
    return result;
  }

  /**
   * Load every saved playlist: cached channels appear at once, then each is refreshed.
   * @returns {Promise<Array<{url: string, count: number, stale: boolean, error?: string}>>}
   */
  async loadAll() {
    const results = [];
    for (const url of this.getUrls()) {
      let cached = null;
      try {
        cached = await kvStore.get(`${this.cachePrefix}:${url}`);
        if (cached && cached.length > 0) this.publish(url, cached);
      } catch (e) {}
      try {
        const channels = await this.download(url);
        await kvStore.set(`${this.cachePrefix}:${url}`, channels);
        this.publish(url, channels);
        results.push({ url, count: channels.length, stale: false });
      } catch (error) {
        console.warn('[playlists] refresh failed for', describePlaylistUrl(url), error && error.message);
        results.push({ url, count: cached ? cached.length : 0, stale: true, error: (error && error.message) || 'failed' });
      }
    }
    return results;
  }
}

export const playlistService = new PlaylistService();

export const sportsPlaylistService = new PlaylistService({
  storageKey: STORAGE_KEYS.SPORTS_PLAYLISTS,
  cachePrefix: 'sports-playlist',
  category: 'sports_playlist',
  builtInUrl: SPORTS_PLAYLIST_URL,
  liveOnly: true
});

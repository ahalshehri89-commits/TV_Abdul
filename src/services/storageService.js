/**
 * TV_Abdul: StorageService
 * Robust localStorage persistence for TV favorites, history, and preferences.
 */

const STORAGE_KEYS = {
  FAVORITES: 'freetv:favorites',
  RECENT: 'freetv:recent',
  LAST_CHANNEL: 'freetv:last_channel',
  SETTINGS: 'freetv:settings',
  CUSTOM_PLAYLISTS: 'freetv:custom_playlists',
  RESUME: 'freetv:resume',
  SPORTS_PLAYLISTS: 'freetv:sports_playlists',
  CHANNEL_HEALTH: 'freetv:channel_health',
  VOD_RECENT: 'freetv:vod_recent',
  YT_PLAYLIST_PROGRESS: 'freetv:yt_playlist_progress'
};

const MAX_VOD_RECENT = 40;
// Fields kept for a recently opened title, so it can be shown even if the catalog changes.
const VOD_SNAPSHOT_FIELDS = ['id', 'category', 'title', 'titleAr', 'poster', 'youtubeId', 'youtubePlaylistId', 'url', 'channel', 'count', 'duration', 'year', 'genreAr'];

// A live channel is hidden after this many failed attempts, each at least FAIL_GAP_MS apart,
// with no successful play in between. One bad evening is not enough to hide a channel.
const HIDE_AFTER_FAILURES = 3;
const FAIL_GAP_MS = 30 * 60 * 1000;
const MAX_HEALTH_ENTRIES = 3000;

export { STORAGE_KEYS };

const MAX_RESUME_ENTRIES = 300;
const RESUME_MIN_SECONDS = 30;
const RESUME_FINISHED_RATIO = 0.95;

const DEFAULT_SETTINGS = {
  preferredQuality: 'auto', // 'auto', '1080p', '720p', 'lowest'
  autoPlayLastChannel: false,
  apiEndpoint: 'https://freetv.fuckyouthisismywebsite.com',
  osdTimeoutSeconds: 5,
  showFailingChannels: false,
  // Where YouTube titles from Movies & Series open: 'app' (the TV's YouTube app) or 'inapp'
  youtubeOpenIn: 'app',
  language: 'en'
};

class StorageService {
  getFavorites() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.FAVORITES);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('Failed to read favorites from localStorage:', e);
      return [];
    }
  }

  isFavorite(channelId) {
    const list = this.getFavorites();
    return list.includes(channelId);
  }

  toggleFavorite(channelId) {
    try {
      let list = this.getFavorites();
      if (list.includes(channelId)) {
        list = list.filter((id) => id !== channelId);
      } else {
        list.push(channelId);
      }
      localStorage.setItem(STORAGE_KEYS.FAVORITES, JSON.stringify(list));
      return list;
    } catch (e) {
      console.warn('Failed to save favorite:', e);
      return this.getFavorites();
    }
  }

  getRecentChannels() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.RECENT);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('Failed to read recent channels from localStorage:', e);
      return [];
    }
  }

  addRecentChannel(channel) {
    if (!channel || !channel.id) return;
    try {
      let list = this.getRecentChannels();
      // Remove if already exists so it moves to front
      list = list.filter((item) => (typeof item === 'string' ? item !== channel.id : item.id !== channel.id));
      // Store minimal summary
      list.unshift({
        id: channel.id,
        number: channel.number,
        name: channel.name,
        logo: channel.logo,
        country: channel.country,
        flag: channel.flag,
        timestamp: Date.now()
      });
      // Cap at 30 items
      if (list.length > 30) list = list.slice(0, 30);
      localStorage.setItem(STORAGE_KEYS.RECENT, JSON.stringify(list));
    } catch (e) {
      console.warn('Failed to save recent channel:', e);
    }
  }

  getLastChannelId() {
    try {
      return localStorage.getItem(STORAGE_KEYS.LAST_CHANNEL);
    } catch (e) {
      return null;
    }
  }

  setLastChannelId(channelId) {
    try {
      localStorage.setItem(STORAGE_KEYS.LAST_CHANNEL, channelId);
    } catch (e) {
      console.warn('Failed to save last channel id:', e);
    }
  }

  getSettings() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : DEFAULT_SETTINGS;
    } catch (e) {
      return DEFAULT_SETTINGS;
    }
  }

  saveSettings(newSettings) {
    try {
      const merged = { ...this.getSettings(), ...newSettings };
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(merged));
      return merged;
    } catch (e) {
      console.warn('Failed to save settings:', e);
      return DEFAULT_SETTINGS;
    }
  }

  /**
   * Resume positions for seekable media (files, on-demand titles), keyed by a stable id.
   */
  getResumeMap() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.RESUME);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  }

  /** @returns {number} seconds to resume from, or 0 to start from the beginning */
  getResumePosition(key) {
    if (!key) return 0;
    const entry = this.getResumeMap()[key];
    return entry ? entry.position || 0 : 0;
  }

  /**
   * Remember where playback stopped. Positions in the first 30 seconds or the last 5%
   * are treated as "not started" / "finished" and clear the entry instead.
   */
  saveResumePosition(key, position, duration = 0) {
    if (!key) return;
    try {
      const map = this.getResumeMap();
      const finished = duration > 0 && position / duration >= RESUME_FINISHED_RATIO;
      if (position < RESUME_MIN_SECONDS || finished) {
        delete map[key];
      } else {
        map[key] = { position: Math.floor(position), duration: Math.floor(duration), timestamp: Date.now() };
        const keys = Object.keys(map);
        if (keys.length > MAX_RESUME_ENTRIES) {
          keys
            .sort((a, b) => map[a].timestamp - map[b].timestamp)
            .slice(0, keys.length - MAX_RESUME_ENTRIES)
            .forEach((oldKey) => delete map[oldKey]);
        }
      }
      localStorage.setItem(STORAGE_KEYS.RESUME, JSON.stringify(map));
    } catch (e) {
      console.warn('Failed to save resume position:', e);
    }
  }

  clearResumePosition(key) {
    this.saveResumePosition(key, 0, 0);
  }

  /** On-demand titles opened recently, newest first. */
  getRecentVod() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.VOD_RECENT);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  recordVodOpened(item, now = Date.now()) {
    if (!item || !item.id) return;
    try {
      const snapshot = { openedAt: now };
      VOD_SNAPSHOT_FIELDS.forEach((field) => {
        if (item[field] !== undefined) snapshot[field] = item[field];
      });
      const list = [snapshot, ...this.getRecentVod().filter((entry) => entry.id !== item.id)].slice(0, MAX_VOD_RECENT);
      localStorage.setItem(STORAGE_KEYS.VOD_RECENT, JSON.stringify(list));
    } catch (e) {}
  }

  removeRecentVod(id) {
    try {
      const list = this.getRecentVod().filter((entry) => entry.id !== id);
      localStorage.setItem(STORAGE_KEYS.VOD_RECENT, JSON.stringify(list));
    } catch (e) {}
  }

  /** Where a playlist (series) was left: { index, position } */
  getPlaylistProgress(listId) {
    try {
      const map = JSON.parse(localStorage.getItem(STORAGE_KEYS.YT_PLAYLIST_PROGRESS) || '{}');
      return map[listId] || null;
    } catch (e) {
      return null;
    }
  }

  savePlaylistProgress(listId, progress) {
    try {
      const map = JSON.parse(localStorage.getItem(STORAGE_KEYS.YT_PLAYLIST_PROGRESS) || '{}');
      map[listId] = progress;
      localStorage.setItem(STORAGE_KEYS.YT_PLAYLIST_PROGRESS, JSON.stringify(map));
    } catch (e) {}
  }

  getChannelHealth() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CHANNEL_HEALTH);
      return data ? JSON.parse(data) : {};
    } catch (e) {
      return {};
    }
  }

  /**
   * Remember whether a live channel played. A success clears its record; a failure counts
   * only when it comes at least 30 minutes after the previous counted one.
   */
  recordChannelResult(channelId, ok, now = Date.now()) {
    if (!channelId) return;
    try {
      const health = this.getChannelHealth();
      const key = String(channelId);
      if (ok) {
        if (!health[key]) return;
        delete health[key];
      } else {
        const entry = health[key] || { fails: 0, lastFailAt: 0 };
        if (now - entry.lastFailAt < FAIL_GAP_MS) return;
        health[key] = { fails: entry.fails + 1, lastFailAt: now };
        const keys = Object.keys(health);
        if (keys.length > MAX_HEALTH_ENTRIES) {
          keys
            .sort((a, b) => health[a].lastFailAt - health[b].lastFailAt)
            .slice(0, keys.length - MAX_HEALTH_ENTRIES)
            .forEach((old) => delete health[old]);
        }
      }
      localStorage.setItem(STORAGE_KEYS.CHANNEL_HEALTH, JSON.stringify(health));
    } catch (e) {}
  }

  /** Ids of live channels that have failed repeatedly and are hidden from the guide. */
  getFailingChannelIds() {
    const health = this.getChannelHealth();
    return new Set(Object.keys(health).filter((id) => health[id].fails >= HIDE_AFTER_FAILURES));
  }

  resetChannelHealth() {
    try {
      localStorage.removeItem(STORAGE_KEYS.CHANNEL_HEALTH);
    } catch (e) {}
  }

  getCustomPlaylists(key = STORAGE_KEYS.CUSTOM_PLAYLISTS) {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      return [];
    }
  }

  addCustomPlaylist(url, key = STORAGE_KEYS.CUSTOM_PLAYLISTS) {
    if (!url || typeof url !== 'string') return [];
    try {
      let list = this.getCustomPlaylists(key);
      if (!list.includes(url)) {
        list.push(url.trim());
        localStorage.setItem(key, JSON.stringify(list));
      }
      return list;
    } catch (e) {
      console.warn('Failed to add custom playlist');
      return this.getCustomPlaylists(key);
    }
  }

  removeCustomPlaylist(url, key = STORAGE_KEYS.CUSTOM_PLAYLISTS) {
    try {
      let list = this.getCustomPlaylists(key);
      list = list.filter((item) => item !== url);
      localStorage.setItem(key, JSON.stringify(list));
      return list;
    } catch (e) {
      return this.getCustomPlaylists(key);
    }
  }
}

export const storageService = new StorageService();

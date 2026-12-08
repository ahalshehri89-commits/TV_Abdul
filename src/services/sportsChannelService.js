/**
 * TV_Abdul: SportsChannelService
 * Builds the Sports screen's channel list by merging three sources:
 *   1. the user's private playlist (sportsPlaylistService) - wins on any name clash,
 *      tagged as paid ("your playlist");
 *   2. the public sports feed synced on-device from iptv-org (channelSyncService);
 *   3. a curated seed of known-good free channels (src/data/sportsChannels.json).
 * Channels are deduplicated by normalised name. Each carries a sport group: the
 * playlist's group-title when present, otherwise a group derived from the name.
 */

import curatedSports from '../data/sportsChannels.json';
import { channelSyncService } from './channelSyncService.js';
import { sportsPlaylistService } from './playlistService.js';

const SPORT_RULES = [
  { group: 'Football', test: /\b(football|soccer|futbol|fussball|calcio|bein|beIN|ssc|kooora|ad ?sports?|alkass|al ?kass|yakoot|al ?araby|al ?arabiya|sport ?tv|antena ?sport|arena ?sport|diema|tyc|trace|africa ?24|premier ?sports?|star ?sports?|sony ?ten|zee ?sports|dd ?sports|ten ?sports|super ?sports|fifa|world ?cup|champions ?league|euro ?20|la ?liga|bundesliga|serie ?a|ligue ?1|premier ?league|saudi ?pro|dوري|دوري)\b/i },
  { group: 'Tennis', test: /\b(tennis|atp|wta|grand ?slam)\b/i },
  { group: 'Motorsport', test: /\b(motorsport|formula|f1|f ?1|motogp|wrc|rally|racing|racers?|nhra|fuel|indycar|indycar|nascar)\b/i },
  { group: 'Combat', test: /\b(combat|ufc|boxing|boxe|mma|fight|fite|wrestling|sumo|karate|judo|taekwondo)\b/i },
  { group: 'Golf', test: /\b(golf|pga)\b/i },
  { group: 'Basketball', test: /\b(basketball|nba|euroleague|wnba)\b/i },
  { group: 'Ice Hockey', test: /\b(ice ?hockey|hockey|nhl|khl|flosport.*hockey|flo ?hockey)\b/i },
  { group: 'Baseball', test: /\b(baseball|mlb)\b/i },
  { group: 'American Football', test: /\b(american ?football|nfl)\b/i },
  { group: 'Rugby', test: /\b(rugby|six ?nations)\b/i },
  { group: 'Cycling', test: /\b(cycling|tour ?de ?france|giro|vuelta)\b/i },
  { group: 'Extreme', test: /\b(extreme|red ?bull|x ?games|surf|skate|snowboard|ski|freestyle)\b/i },
  { group: 'General', test: /\b(sport|espn|sky ?sports?|canal ?\+ ?sport|eurosport|olympic|overtime|unbeaten|marquee|willow|cricket|poker|snooker|darts|esports|gaming|freesports)\b/i }
];

/** Derive a sport group from a channel name (and tvg-id as a hint). */
export function deriveSportGroup(name, tvgId = '') {
  const text = `${name} ${tvgId}`;
  for (const rule of SPORT_RULES) {
    if (rule.test.test(text)) return rule.group;
  }
  return 'General';
}

/** Normalise a channel name for deduplication: lower-case, strip quality/brackets/whitespace. */
export function normalizeChannelName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((1080p|720p|576p|480p|360p|4k|2160p|hd|sd|fhd|uhd)\)/gi, ' ')
    .replace(/@.+/g, ' ')
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .trim();
}

/** A channel's streams, whether given as a list or as a single "url" (the curated file's form). */
export function streamsOf(ch) {
  if (Array.isArray(ch.streams) && ch.streams.length > 0) return ch.streams.filter((s) => s && s.url);
  return ch.url ? [{ url: ch.url, quality: ch.quality || 'HD' }] : [];
}

function toChannel({ id, name, logo, group, tvgId, country, flag, streams, source, paid }) {
  return {
    id,
    name,
    logo: logo || null,
    group,
    tvgId: tvgId || undefined,
    country: country || '',
    flag: flag || '📺',
    categories: ['sports'],
    bestQuality: (streams && streams[0] && streams[0].quality) || 'HD',
    source,
    paid,
    streams
  };
}

/**
 * Merge the three sources into one list.
 * @param {{playlist?: Array, synced?: Array, curated?: Array}} [sources]
 *   Defaults read the live services, so the function is testable with fixtures.
 * @returns {Array} channels, playlist first (paid), then synced, then curated
 */
export function buildSportsChannels(sources = {}) {
  const playlist = sources.playlist !== undefined ? sources.playlist : sportsPlaylistService.getChannels();
  const synced = sources.synced !== undefined ? sources.synced : [];
  const curated = sources.curated !== undefined ? sources.curated : curatedSports;

  const byKey = new Map();
  const order = [];

  const add = (ch) => {
    const key = normalizeChannelName(ch.name);
    // A channel with nothing to play is left out, so a later source can still supply it.
    if (!key || !ch.streams || ch.streams.length === 0) return;
    if (byKey.has(key)) return; // first source wins (playlist > synced > curated)
    byKey.set(key, ch);
    order.push(key);
  };

  // 1. Private playlist (paid, wins on clash)
  for (const ch of playlist || []) {
    add(
      toChannel({
        id: ch.id,
        name: ch.name,
        logo: ch.logo,
        group: ch.group || deriveSportGroup(ch.name, ch.tvgId),
        tvgId: ch.tvgId,
        country: ch.country,
        flag: ch.flag,
        streams: streamsOf(ch),
        source: 'playlist',
        paid: true
      })
    );
  }

  // 2. Public synced feed (iptv-org sports)
  for (const ch of synced || []) {
    add(
      toChannel({
        id: ch.id,
        name: ch.name,
        logo: ch.logo,
        group: ch.group && ch.group !== 'Sports' ? ch.group : deriveSportGroup(ch.name, ch.tvgId),
        tvgId: ch.tvgId,
        country: ch.country,
        flag: ch.flag,
        streams: streamsOf(ch),
        source: 'iptv-org',
        paid: false
      })
    );
  }

  // 3. Curated seed (known-good free)
  for (const ch of curated || []) {
    add(
      toChannel({
        id: ch.id,
        name: ch.name,
        logo: ch.logo,
        group: ch.group || deriveSportGroup(ch.name),
        tvgId: ch.tvgId,
        country: ch.country,
        flag: ch.flag,
        streams: streamsOf(ch),
        source: 'curated',
        paid: false
      })
    );
  }

  return order.map((key) => byKey.get(key));
}

/** Distinct group names in first-seen order, for the filter pills. */
export function sportsGroups(channels) {
  const seen = new Set();
  channels.forEach((ch) => ch.group && seen.add(ch.group));
  return [...seen];
}

class SportsChannelService {
  constructor() {
    this.channels = [];
    this.loadedAt = 0;
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch (e) {}
    });
  }

  /**
   * (Re)build the merged list. The synced feed is read from the on-device cache
   * populated by channelSyncService; trigger a sync first if it is empty.
   */
  async load({ force = false } = {}) {
    if (!force && this.channels.length > 0) {
      return this.channels;
    }
    let synced = await channelSyncService.loadCachedChannels();
    if ((!synced || synced.length === 0) || force) {
      const result = await channelSyncService.sync({ force });
      if (result && result.status === 'success' && result.channels) synced = result.channels;
      else synced = synced || [];
    }
    // Keep only the sports feed entries (the sync merges several categories).
    const sportsSynced = (synced || []).filter((ch) => ch.categories && ch.categories.includes('sports'));
    this.channels = buildSportsChannels({ playlist: sportsPlaylistService.getChannels(), synced: sportsSynced });
    this.loadedAt = Date.now();
    this.publish();
    return this.channels;
  }

  getChannels() {
    return this.channels;
  }

  /** Count per source, for the settings status line. */
  sourceCounts() {
    const counts = { playlist: 0, 'iptv-org': 0, curated: 0 };
    this.channels.forEach((ch) => {
      if (counts[ch.source] !== undefined) counts[ch.source] += 1;
    });
    return counts;
  }
}

export const sportsChannelService = new SportsChannelService();
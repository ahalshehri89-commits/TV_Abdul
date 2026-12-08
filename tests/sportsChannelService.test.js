import { describe, it, expect, vi } from 'vitest';
import { buildSportsChannels, sportsGroups, deriveSportGroup, normalizeChannelName } from '../src/services/sportsChannelService.js';

const playlist = [
  { id: 'pl-1', name: 'beIN Sports 1 HD', logo: 'http://l/1.png', group: 'Football', tvgId: 'beINSports1.qa', country: 'QA', flag: '🇶🇦', streams: [{ url: 'http://p/1.m3u8', quality: '1080p' }] },
  { id: 'pl-2', name: 'My Racing Channel', logo: null, group: '', tvgId: '', country: '', flag: '📋', streams: [{ url: 'http://p/2.m3u8', quality: '720p' }] }
];

const synced = [
  { id: 'sync-1', name: 'beIN Sports 1 HD', tvgId: 'beINSports1.qa', country: 'QA', group: 'Sports', logo: 'http://s/1.png', streams: [{ url: 'http://s/1.m3u8', quality: '1080p' }] },
  { id: 'sync-2', name: 'Tennis Channel', tvgId: 'TennisChannel.us', country: 'US', group: 'Sports', logo: null, streams: [{ url: 'http://s/2.m3u8', quality: '1080p' }] }
];

const curated = [
  { id: 'cur-1', name: 'beIN Sports 1 HD', group: 'Football', url: 'http://c/1.m3u8' },
  { id: 'cur-2', name: 'Red Bull TV', group: 'Extreme', url: 'http://c/2.m3u8' }
];

describe('deriveSportGroup', () => {
  it('classifies channels by name keywords', () => {
    expect(deriveSportGroup('beIN Sports 1')).toBe('Football');
    expect(deriveSportGroup('Tennis Channel')).toBe('Tennis');
    expect(deriveSportGroup('Rally TV')).toBe('Motorsport');
    expect(deriveSportGroup('FITE TV')).toBe('Combat');
    expect(deriveSportGroup('30A Golf Kingdom')).toBe('Golf');
    expect(deriveSportGroup('NBA AntenaPlay')).toBe('Basketball');
    expect(deriveSportGroup('NHL Network')).toBe('Ice Hockey');
    expect(deriveSportGroup('Red Bull TV')).toBe('Extreme');
    expect(deriveSportGroup('Some Unknown Channel')).toBe('General');
  });
});

describe('normalizeChannelName', () => {
  it('strips quality tags, brackets and punctuation', () => {
    expect(normalizeChannelName('beIN Sports 1 HD (1080p)')).toBe('bein sports 1 hd');
    expect(normalizeChannelName('A Spor SD [Not 24/7]')).toBe('a spor sd');
    expect(normalizeChannelName('  Canal+  Sport  ')).toBe('canal sport');
  });
});

describe('buildSportsChannels', () => {
  it('merges the three sources with playlist winning on name clashes', () => {
    const channels = buildSportsChannels({ playlist, synced, curated });
    const byName = (n) => channels.find((c) => c.name === n);
    // beIN appears in all three; the playlist copy must win.
    const bein = byName('beIN Sports 1 HD');
    expect(bein.source).toBe('playlist');
    expect(bein.paid).toBe(true);
    expect(bein.streams[0].url).toBe('http://p/1.m3u8');
    // No duplicate beIN entries.
    expect(channels.filter((c) => c.name === 'beIN Sports 1 HD')).toHaveLength(1);
    // Synced-only channel present.
    expect(byName('Tennis Channel').source).toBe('iptv-org');
    // Curated-only channel present.
    expect(byName('Red Bull TV').source).toBe('curated');
  });

  it('derives a group for playlist channels that lack one', () => {
    const channels = buildSportsChannels({ playlist, synced: [], curated: [] });
    const racing = channels.find((c) => c.name === 'My Racing Channel');
    expect(racing.group).toBe('Motorsport');
    expect(racing.paid).toBe(true);
  });

  it('prefers a real playlist group-title over the derived one', () => {
    const channels = buildSportsChannels({ playlist, synced: [], curated: [] });
    const bein = channels.find((c) => c.name === 'beIN Sports 1 HD');
    expect(bein.group).toBe('Football');
  });

  it('lists distinct groups in first-seen order', () => {
    const channels = buildSportsChannels({ playlist, synced, curated });
    const groups = sportsGroups(channels);
    expect(groups).toContain('Football');
    expect(groups).toContain('Tennis');
    expect(groups).toContain('Extreme');
    expect(groups[0]).toBe('Football');
  });

  it('keeps the curated file\'s stream addresses (given as "url")', () => {
    const channels = buildSportsChannels({ playlist: [], synced: [], curated });
    expect(channels.find((c) => c.name === 'Red Bull TV').streams).toEqual([{ url: 'http://c/2.m3u8', quality: 'HD' }]);
  });

  it('leaves out channels with nothing to play, so another source can supply them', () => {
    const channels = buildSportsChannels({
      playlist: [{ id: 'p', name: 'Red Bull TV', streams: [] }],
      synced: [{ id: 's', name: 'Broken Feed', streams: [] }],
      curated
    });
    expect(channels.some((c) => c.name === 'Broken Feed')).toBe(false);
    expect(channels.find((c) => c.name === 'Red Bull TV').source).toBe('curated');
    channels.forEach((c) => expect(c.streams.length).toBeGreaterThan(0));
  });

  it('gives every bundled curated channel something to play', async () => {
    const bundled = (await import('../src/data/sportsChannels.json')).default;
    const channels = buildSportsChannels({ playlist: [], synced: [], curated: bundled });
    expect(channels).toHaveLength(bundled.length);
    channels.forEach((c) => expect(c.streams[0].url).toMatch(/^https:\/\//));
  });
});

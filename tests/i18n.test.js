import { describe, it, expect } from 'vitest';
import { t, pick, __testing } from '../src/i18n.js';

describe('interface language', () => {
  const { STRINGS } = __testing;

  it('has an Arabic label for every English label, and no extra ones', () => {
    const en = Object.keys(STRINGS.en).sort();
    const ar = Object.keys(STRINGS.ar).sort();
    expect(ar.filter((k) => !en.includes(k))).toEqual([]);
    expect(en.filter((k) => !ar.includes(k))).toEqual([]);
  });

  it('keeps the same placeholders in both languages', () => {
    const names = (text) => (text.match(/\{(\w+)\}/g) || []).sort().join(',');
    Object.keys(STRINGS.en).forEach((key) => {
      expect(`${key}:${names(STRINGS.ar[key])}`).toBe(`${key}:${names(STRINGS.en[key])}`);
    });
  });

  it('fills placeholders and falls back to the key when a label is missing', () => {
    expect(t('grid.showing', { shown: 60, total: 4300 })).toBe('Showing 60 of 4300 channels • move down to load more');
    expect(t('no.such.key')).toBe('no.such.key');
    expect(t('vod.episode')).toBe('Episode ');
  });

  it('picks the field that matches the interface language', () => {
    expect(pick('Cairo Station', 'باب الحديد')).toBe('Cairo Station');
    expect(pick('', 'باب الحديد')).toBe('باب الحديد');
  });
});

import { describe, expect, it } from 'vitest';
import { parseRank, rankIconPath, rankSortScore } from './ranks';

describe('rank helpers', () => {
  it('maps rank labels to downloaded icon paths', () => {
    expect(rankIconPath('Radiant')).toBe('/ranks/radiant.png');
    expect(rankIconPath('Immortal 3')).toBe('/ranks/immortal-3.png');
    expect(rankIconPath('iron 1')).toBe('/ranks/iron-1.png');
    expect(rankIconPath('Unranked')).toBe('/ranks/unranked.png');
    expect(rankIconPath('')).toBe('/ranks/unranked.png');
  });

  it('orders ranks from Radiant down to Iron, with higher divisions first', () => {
    const ordered = ['Iron 1', 'Radiant', 'Gold 2', 'Immortal 3', 'Immortal 1', 'Ascendant 3', 'Bronze 2', 'Diamond 3', 'Unranked']
      .sort((a, b) => rankSortScore(b) - rankSortScore(a));
    expect(ordered).toEqual(['Radiant', 'Immortal 3', 'Immortal 1', 'Ascendant 3', 'Diamond 3', 'Gold 2', 'Bronze 2', 'Iron 1', 'Unranked']);
  });

  it('falls back to text for unknown ranks and puts them last', () => {
    expect(parseRank('Unrated')).toEqual({ label: 'Unrated', score: -1, iconPath: null });
    expect(rankSortScore('Unrated')).toBeLessThan(rankSortScore('Unranked'));
  });
});

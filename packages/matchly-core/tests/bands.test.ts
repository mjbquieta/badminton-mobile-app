import { describe, it, expect } from 'vitest';
import {
  getVisibleSkillTiers,
  getSkillBandPresets,
  isLevelInBand,
  formatLevelLabel,
  normalizeLevelForScale,
} from '../src/levels/bands';

describe('skill tiers and bands', () => {
  it('returns 7 canonical tiers for 7-tier and [1,3,5,7] for 4-tier', () => {
    expect(getVisibleSkillTiers('7-tier')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getVisibleSkillTiers('4-tier')).toEqual([1, 3, 5, 7]);
  });

  it('includes all 7-tier presets including Intermediate-High Intermediate and Mix', () => {
    const bands = getSkillBandPresets('7-tier');
    expect(bands.map((b) => [b.minTier, b.maxTier])).toEqual([
      [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [1, 7],
    ]);
    expect(bands.every((b) => b.id.length > 0 && b.label.length > 0)).toBe(true);
    expect(bands[bands.length - 1]?.label).toMatch(/Mix/i);
  });

  it('returns 4-tier presets including Mix', () => {
    const bands = getSkillBandPresets('4-tier');
    expect(bands.map((b) => [b.minTier, b.maxTier])).toEqual([
      [1, 3], [3, 5], [5, 7], [1, 7],
    ]);
    expect(bands.every((b) => b.id.length > 0 && b.label.length > 0)).toBe(true);
    expect(bands[bands.length - 1]?.label).toMatch(/Mix/i);
  });

  it('safely excludes players missing a sport rating from band matching', () => {
    expect(isLevelInBand(undefined, 1, 7)).toBe(false);
    expect(isLevelInBand(3, 2, 3)).toBe(true);
    expect(isLevelInBand(2, 2, 3)).toBe(true);
    expect(isLevelInBand(4, 2, 3)).toBe(false);
    expect(isLevelInBand(1, 2, 3)).toBe(false);
  });

  it('maps 7-tier ratings cleanly when a club switches to 4-tier view', () => {
    expect(normalizeLevelForScale(1, '4-tier')).toBe(1);
    expect(normalizeLevelForScale(2, '4-tier')).toBe(1);
    expect(normalizeLevelForScale(3, '4-tier')).toBe(3);
    expect(normalizeLevelForScale(4, '4-tier')).toBe(3);
    expect(normalizeLevelForScale(5, '4-tier')).toBe(5);
    expect(normalizeLevelForScale(6, '4-tier')).toBe(5);
    expect(normalizeLevelForScale(7, '4-tier')).toBe(7);

    expect(normalizeLevelForScale(4, '7-tier')).toBe(4);
    expect(formatLevelLabel(4, true)).toBe('H.Int');
    expect(formatLevelLabel(4)).toBe('High Intermediate');
    expect(formatLevelLabel(1)).toBe('Beginner');
    expect(formatLevelLabel(7)).toBe('Pro');
  });
});

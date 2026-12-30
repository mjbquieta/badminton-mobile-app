import type { LevelScale, SkillBand, SkillTier } from '@matchly/types';

interface SkillTierLabel {
  readonly full: string;
  readonly compact: string;
}

const SKILL_TIER_LABELS: Readonly<Record<SkillTier, SkillTierLabel>> = {
  1: { full: 'Beginner', compact: 'Beg' },
  2: { full: 'High Beginner', compact: 'H.Beg' },
  3: { full: 'Intermediate', compact: 'Int' },
  4: { full: 'High Intermediate', compact: 'H.Int' },
  5: { full: 'Advanced', compact: 'Adv' },
  6: { full: 'High Advanced', compact: 'H.Adv' },
  7: { full: 'Pro', compact: 'Pro' },
};

const VISIBLE_TIERS_BY_SCALE: Readonly<Record<LevelScale, readonly SkillTier[]>> = {
  '7-tier': [1, 2, 3, 4, 5, 6, 7],
  '4-tier': [1, 3, 5, 7],
};

const FOUR_TIER_NORMALIZATION: Readonly<Record<SkillTier, SkillTier>> = {
  1: 1,
  2: 1,
  3: 3,
  4: 3,
  5: 5,
  6: 5,
  7: 7,
};

const SKILL_BAND_PRESETS_BY_SCALE: Readonly<Record<LevelScale, readonly SkillBand[]>> = {
  '7-tier': [
    { id: '1-2', label: 'Beginner – High Beginner', minTier: 1, maxTier: 2 },
    { id: '2-3', label: 'High Beginner – Intermediate', minTier: 2, maxTier: 3 },
    { id: '3-4', label: 'Intermediate – High Intermediate', minTier: 3, maxTier: 4 },
    { id: '4-5', label: 'High Intermediate – Advanced', minTier: 4, maxTier: 5 },
    { id: '5-6', label: 'Advanced – High Advanced', minTier: 5, maxTier: 6 },
    { id: '6-7', label: 'High Advanced – Pro', minTier: 6, maxTier: 7 },
    { id: '1-7', label: 'Mix (All Tiers)', minTier: 1, maxTier: 7 },
  ],
  '4-tier': [
    { id: '1-3', label: 'Beginner – Intermediate', minTier: 1, maxTier: 3 },
    { id: '3-5', label: 'Intermediate – Advanced', minTier: 3, maxTier: 5 },
    { id: '5-7', label: 'Advanced – Pro', minTier: 5, maxTier: 7 },
    { id: '1-7', label: 'Mix (All Tiers)', minTier: 1, maxTier: 7 },
  ],
};

/** Return the skill tiers presented in UI pickers for the given club scale. */
export function getVisibleSkillTiers(scale: LevelScale): SkillTier[] {
  return [...VISIBLE_TIERS_BY_SCALE[scale]];
}

/** Return the preset skill bands (including Mix) for the given club scale. */
export function getSkillBandPresets(scale: LevelScale): SkillBand[] {
  return SKILL_BAND_PRESETS_BY_SCALE[scale].map((band) => ({ ...band }));
}

/** Check whether an optional player skill rating falls inclusively within [minTier, maxTier]. */
export function isLevelInBand(
  level: SkillTier | undefined,
  minTier: SkillTier,
  maxTier: SkillTier,
): boolean {
  if (level === undefined) {
    return false;
  }
  return level >= minTier && level <= maxTier;
}

/** Format a canonical 1..7 skill tier as a full or compact display label. */
export function formatLevelLabel(level: SkillTier, compact = false): string {
  const labels = SKILL_TIER_LABELS[level];
  return compact ? labels.compact : labels.full;
}

/** Map a canonical 7-tier rating into the active club scale without mutating stored data. */
export function normalizeLevelForScale(level: SkillTier, scale: LevelScale): SkillTier {
  if (scale === '7-tier') {
    return level;
  }
  return FOUR_TIER_NORMALIZATION[level];
}

import type { SportId } from './sport';

/** Player gender marker (QM reference badge only in v1; omitted from public live displays). */
export type Gender = 'MALE' | 'FEMALE';

/** Canonical 7-tier numeric skill rating stored per player and sport. */
export type SkillTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Club-level skill picker granularity ('7-tier' default, or '4-tier' simplified view). */
export type LevelScale = '7-tier' | '4-tier';

/** Named skill-tier range used for queue presets and optional court pinning. */
export interface SkillBand {
  id: string;
  label: string;
  minTier: SkillTier;
  maxTier: SkillTier;
}

/** Multi-tenant club profile owned by an authenticated QueueMaster account. */
export interface Club {
  id: string;
  ownerUserId: string;
  name: string;
  enabledSports: SportId[];
  levelScale: LevelScale;
  defaultCourtCount: number;
  createdAt: number;
  updatedAt: number;
}

/** Club roster player with per-sport skill ratings. */
export interface Player {
  id: string;
  clubId: string;
  name: string;
  gender: Gender;
  defaultActive: boolean;
  archived: boolean;
  sportLevels: Record<string, SkillTier>;
  createdAt?: number;
  updatedAt?: number;
}

import type { SkillTier } from './player';
import type { MatchFormat } from './sport';

/** Discriminator between pre-paired QM matches and 4-off/4-on pickleball paddle stacks. */
export type QueueItemKind = 'match' | 'stack';

/** Lifecycle status of an entry in the Up Next queue. */
export type QueueItemStatus = 'queued' | 'promoted' | 'cancelled';

/** Upcoming match or paddle stack waiting for an open court. */
export interface QueueItem {
  id: string;
  sessionId: string;
  position: number;
  kind: QueueItemKind;
  format: MatchFormat;
  skillBandLabel: string;
  skillBandMin: SkillTier;
  skillBandMax: SkillTier;
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
  status: QueueItemStatus;
  createdAt: number;
}

/** Mandatory disposition chosen when removing or replacing a player in an upcoming queue item. */
export type SwapDisposition = 'queue_next' | 'queue_last' | 'pause_away';

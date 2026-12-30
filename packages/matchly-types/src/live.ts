import type { LevelScale, Player, SkillTier } from './player';
import type { QueueItem, QueueItemKind } from './queue';
import type {
  DeferPriority,
  MatchPlayerSnapshot,
  MatchRecord,
  QueueSession,
  SessionCourt,
  SessionPlayer,
  SessionStatus,
} from './session';
import type { MatchFormat, QueueMode, SportId } from './sport';

/** Sanitized court view exposed on the zero-login Live TV Display (no club/user identifiers). */
export interface LiveDisplayCourt {
  id: string;
  name: string;
  format: MatchFormat;
  skillBandMin: SkillTier | null;
  skillBandMax: SkillTier | null;
  sortOrder: number;
  activeMatch: {
    id: string;
    format: MatchFormat;
    teamA: MatchPlayerSnapshot[];
    teamB: MatchPlayerSnapshot[];
    startedAt: number;
  } | null;
}

/** Sanitized upcoming match or paddle stack exposed on the public Live TV Display. */
export interface LiveDisplayQueueItem {
  id: string;
  position: number;
  kind: QueueItemKind;
  format: MatchFormat;
  skillBandLabel: string;
  skillBandMin: SkillTier;
  skillBandMax: SkillTier;
  teamA: MatchPlayerSnapshot[];
  teamB: MatchPlayerSnapshot[];
  isReady: boolean;
}

/** Sanitized active waiting player entry (explicitly excludes gender, email, clubId, ownerUserId, and away players). */
export interface LiveDisplayWaitingPlayer {
  id: string;
  name: string;
  level: SkillTier | null;
  gamesPlayed: number;
  waitSince: number;
  deferPriority: DeferPriority;
}

/**
 * Public read-only live display payload served at `/live/[shareCode]`.
 * Explicitly excludes email, gender, clubId, and ownerUserId.
 */
export interface LiveDisplayProjection {
  shareCode: string;
  clubName: string;
  sessionName: string;
  sportId: SportId;
  queueMode: QueueMode;
  status: SessionStatus;
  levelScale: LevelScale;
  startedAt: number;
  endedAt: number | null;
  courts: LiveDisplayCourt[];
  upNext: LiveDisplayQueueItem[];
  waitingOrder: LiveDisplayWaitingPlayer[];
  updatedAt: number;
}

/** Full authenticated QueueMaster state for `/sessions/[id]`. */
export interface SessionBoardState {
  session: QueueSession;
  clubName: string;
  levelScale: LevelScale;
  courts: SessionCourt[];
  activeMatches: MatchRecord[];
  queueItems: QueueItem[];
  sessionPlayers: SessionPlayer[];
  players: Player[];
  recentMatches: MatchRecord[];
}

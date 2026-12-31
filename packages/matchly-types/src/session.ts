import type { SkillTier } from './player';
import type { MatchFormat, QueueMode, SportId } from './sport';

/** Lifecycle status of a live queueing session. */
export type SessionStatus = 'active' | 'completed';

/** Availability state of a player checked into a session. */
export type SessionPlayerAvailability = 'active' | 'away';

/** One-shot queue deferral priority applied when swapping a player out as "Queue next". */
export type DeferPriority = 'next' | null;

/** Live or completed multi-court queueing session for a single sport. */
export interface QueueSession {
  id: string;
  clubId: string;
  sportId: SportId;
  name: string;
  queueMode: QueueMode;
  status: SessionStatus;
  shareCode: string;
  startedAt: number;
  endedAt: number | null;
  createdAt: number;
}

/** Per-session participation, fairness counters, and availability for a club player. */
export interface SessionPlayer {
  sessionId: string;
  playerId: string;
  status: SessionPlayerAvailability;
  gamesPlayed: number;
  queueGamesOffset: number;
  wins: number;
  waitSince: number;
  deferPriority: DeferPriority;
}

/** Court configured within a queueing session, with optional skill-band pinning. */
export interface SessionCourt {
  id: string;
  sessionId: string;
  name: string;
  format: MatchFormat;
  skillBandMin: SkillTier | null;
  skillBandMax: SkillTier | null;
  activeMatchId: string | null;
  sortOrder: number;
}

/** Immutable player snapshot captured onto a match record when play begins. */
export interface MatchPlayerSnapshot {
  id: string;
  name: string;
  level: SkillTier | null;
}

/** Lifecycle state of a match record. */
export type MatchStatus = 'in_progress' | 'completed' | 'cancelled';

/** Persisted match record for active play and historical leaderboards. */
export interface MatchRecord {
  id: string;
  sessionId: string;
  clubId: string;
  sportId: SportId;
  courtId: string | null;
  courtNameSnapshot: string;
  format: MatchFormat;
  teamA: MatchPlayerSnapshot[];
  teamB: MatchPlayerSnapshot[];
  scoreA: number | null;
  scoreB: number | null;
  winner: 'A' | 'B' | null;
  status: MatchStatus;
  startedAt: number;
  finishedAt: number | null;
}

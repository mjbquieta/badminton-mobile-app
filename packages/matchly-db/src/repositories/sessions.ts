import { randomInt } from 'node:crypto';
import {
  getSportDefinition,
  isStackReady,
  sortWaitingPool,
} from '@matchly/core';
import type {
  LiveDisplayCourt,
  LiveDisplayProjection,
  LiveDisplayQueueItem,
  LiveDisplayWaitingPlayer,
  MatchFormat,
  MatchPlayerSnapshot,
  MatchRecord,
  Player,
  QueueItem,
  QueueMode,
  QueueSession,
  SessionBoardState,
  SessionCourt,
  SessionPlayer,
  SessionPlayerAvailability,
  SkillTier,
  SportId,
} from '@matchly/types';
import { and, asc, desc, eq, inArray, type ExtractTablesWithRelations } from 'drizzle-orm';
import type { PgTransaction } from 'drizzle-orm/pg-core';
import type { PostgresJsQueryResultHKT } from 'drizzle-orm/postgres-js';
import { db, type MatchlyDatabase } from '../client';
import { notifySessionUpdate } from '../realtime/notify';
import * as schema from '../schema';
import {
  clubs,
  matches,
  players,
  playerSportLevels,
  queueItems,
  queueSessions,
  sessionCourts,
  sessionPlayers,
} from '../schema';

const SHARE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SHARE_CODE_LENGTH = 6;
const MAX_SHARE_CODE_ATTEMPTS = 5;
const RECENT_MATCHES_LIMIT = 50;

/** Drizzle database or active PostgreSQL transaction bound to the Matchly schema. */
export type DbExecutor =
  | MatchlyDatabase
  | PgTransaction<
      PostgresJsQueryResultHKT,
      typeof schema,
      ExtractTablesWithRelations<typeof schema>
    >;

/** Thrown when a requested entity does not exist or is outside the caller's club scope. */
export class NotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** Thrown when an authenticated caller is denied access to a resource. */
export class ForbiddenError extends Error {
  readonly statusCode = 403;
  constructor(message: string) {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** Thrown when a write violates a uniqueness or state conflict constraint. */
export class ConflictError extends Error {
  readonly statusCode = 409;
  readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'ConflictError';
    this.code = code;
  }
}

/** Thrown when a live queueing or session input violates domain invariants. */
export class QueueValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'QueueValidationError';
  }
}

/** Input shape for creating a court during session creation. */
export interface CreateSessionCourtInput {
  name: string;
  format?: MatchFormat;
  skillBandMin?: SkillTier | null;
  skillBandMax?: SkillTier | null;
}

/** Input shape for enrolling an initial club player into a new session. */
export interface CreateSessionPlayerInput {
  playerId: string;
  status?: SessionPlayerAvailability;
  level?: SkillTier;
}

/** Input shape for creating a queueing session along with its courts and initial roster. */
export interface CreateSessionInput {
  sportId: SportId;
  name: string;
  queueMode?: QueueMode;
  courts: CreateSessionCourtInput[];
  initialPlayers?: CreateSessionPlayerInput[];
}

/** Inspect a Postgres or Drizzle-wrapped error for a specific SQLSTATE code. */
export function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === 'string') {
    return direct;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const causeCode = (cause as { code?: unknown }).code;
    if (typeof causeCode === 'string') {
      return causeCode;
    }
  }
  return undefined;
}

/** Return the Postgres constraint name when present on a direct or wrapped error. */
export function getPgConstraintName(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const direct =
    (error as { constraint_name?: unknown; constraint?: unknown }).constraint_name ??
    (error as { constraint?: unknown }).constraint;
  if (typeof direct === 'string') {
    return direct;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const causeConstraint =
      (cause as { constraint_name?: unknown; constraint?: unknown }).constraint_name ??
      (cause as { constraint?: unknown }).constraint;
    if (typeof causeConstraint === 'string') {
      return causeConstraint;
    }
  }
  return undefined;
}

/** Validate a skill tier value is an integer between 1 and 7 inclusive. */
export function assertValidSkillTier(level: number): asserts level is SkillTier {
  if (!Number.isInteger(level) || level < 1 || level > 7) {
    throw new QueueValidationError(`Skill level must be an integer between 1 and 7; received ${level}`);
  }
}

/** Validate optional skill-band pin bounds are either both null or ordered integers in 1..7. */
export function assertValidSkillBandPin(
  min: SkillTier | null,
  max: SkillTier | null,
): void {
  if (min === null && max === null) {
    return;
  }
  if (min === null || max === null) {
    throw new QueueValidationError('Skill-band pin must specify both min and max tiers, or neither');
  }
  assertValidSkillTier(min);
  assertValidSkillTier(max);
  if (min > max) {
    throw new QueueValidationError(`Skill-band min (${min}) cannot exceed max (${max})`);
  }
}

/** Generate a 6-character unambiguous uppercase share code excluding 0, O, 1, and I. */
export function generateShareCode(): string {
  let code = '';
  for (let i = 0; i < SHARE_CODE_LENGTH; i += 1) {
    code += SHARE_CODE_ALPHABET[randomInt(0, SHARE_CODE_ALPHABET.length)];
  }
  return code;
}

/** Map a `queue_sessions` row to its `@matchly/types` domain contract. */
export function mapQueueSessionRow(
  row: typeof queueSessions.$inferSelect,
): QueueSession {
  return {
    id: row.id,
    clubId: row.clubId,
    sportId: row.sportId,
    name: row.name,
    queueMode: row.queueMode,
    status: row.status,
    shareCode: row.shareCode,
    startedAt: row.startedAt.getTime(),
    endedAt: row.endedAt ? row.endedAt.getTime() : null,
    createdAt: row.createdAt.getTime(),
  };
}

/** Map a `session_courts` row to its `@matchly/types` domain contract. */
export function mapSessionCourtRow(
  row: typeof sessionCourts.$inferSelect,
): SessionCourt {
  return {
    id: row.id,
    sessionId: row.sessionId,
    name: row.name,
    format: row.format,
    skillBandMin: row.skillBandMin,
    skillBandMax: row.skillBandMax,
    activeMatchId: row.activeMatchId,
    sortOrder: row.sortOrder,
  };
}

/** Map a `session_players` row to its `@matchly/types` domain contract. */
export function mapSessionPlayerRow(
  row: typeof sessionPlayers.$inferSelect,
): SessionPlayer {
  return {
    sessionId: row.sessionId,
    playerId: row.playerId,
    status: row.status,
    gamesPlayed: row.gamesPlayed,
    queueGamesOffset: row.queueGamesOffset,
    wins: row.wins,
    waitSince: row.waitSince.getTime(),
    deferPriority: row.deferPriority,
  };
}

/** Map a `queue_items` row to its `@matchly/types` domain contract. */
export function mapQueueItemRow(row: typeof queueItems.$inferSelect): QueueItem {
  return {
    id: row.id,
    sessionId: row.sessionId,
    position: row.position,
    kind: row.kind,
    format: row.format,
    skillBandLabel: row.skillBandLabel,
    skillBandMin: row.skillBandMin,
    skillBandMax: row.skillBandMax,
    teamAPlayerIds: [...row.teamAPlayerIds],
    teamBPlayerIds: [...row.teamBPlayerIds],
    status: row.status,
    createdAt: row.createdAt.getTime(),
  };
}

/** Map a `matches` row to its `@matchly/types` domain contract. */
export function mapMatchRow(row: typeof matches.$inferSelect): MatchRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    clubId: row.clubId,
    sportId: row.sportId,
    courtId: row.courtId,
    courtNameSnapshot: row.courtNameSnapshot,
    format: row.format,
    teamA: row.teamA.map((p) => ({ id: p.id, name: p.name, level: p.level })),
    teamB: row.teamB.map((p) => ({ id: p.id, name: p.name, level: p.level })),
    scoreA: row.scoreA,
    scoreB: row.scoreB,
    winner: row.winner,
    status: row.status,
    startedAt: row.startedAt.getTime(),
    finishedAt: row.finishedAt ? row.finishedAt.getTime() : null,
  };
}

function sanitizeSnapshot(snapshot: MatchPlayerSnapshot): MatchPlayerSnapshot {
  return {
    id: snapshot.id,
    name: snapshot.name,
    level: snapshot.level,
  };
}

function getPlayerSportLevel(
  player: Player,
  sportId: SportId,
): SkillTier | null {
  return Object.prototype.hasOwnProperty.call(player.sportLevels, sportId)
    ? player.sportLevels[sportId]
    : null;
}

/**
 * Purely project an authenticated `SessionBoardState` into the sanitized public
 * `LiveDisplayProjection` served at `/live/[shareCode]`.
 * Explicitly omits `gender`, `email`, `clubId`, `ownerUserId`, private roster fields,
 * and `away` players.
 */
export function buildLiveDisplayProjection(
  board: SessionBoardState,
  now = Date.now(),
): LiveDisplayProjection {
  const { session } = board;
  const playersById = new Map<string, Player>();
  for (const player of board.players) {
    playersById.set(player.id, player);
  }

  const activeMatchesById = new Map<string, MatchRecord>();
  const busyPlayerIds = new Set<string>();
  for (const match of board.activeMatches) {
    if (match.status !== 'in_progress') {
      continue;
    }
    activeMatchesById.set(match.id, match);
    for (const p of match.teamA) {
      busyPlayerIds.add(p.id);
    }
    for (const p of match.teamB) {
      busyPlayerIds.add(p.id);
    }
  }

  const queuedItems = board.queueItems
    .filter((item) => item.status === 'queued')
    .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);

  for (const item of queuedItems) {
    for (const id of item.teamAPlayerIds) {
      busyPlayerIds.add(id);
    }
    for (const id of item.teamBPlayerIds) {
      busyPlayerIds.add(id);
    }
  }

  const courts: LiveDisplayCourt[] = [...board.courts]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((court) => {
      const activeMatch = court.activeMatchId
        ? activeMatchesById.get(court.activeMatchId) ?? null
        : null;
      return {
        id: court.id,
        name: court.name,
        format: court.format,
        skillBandMin: court.skillBandMin,
        skillBandMax: court.skillBandMax,
        sortOrder: court.sortOrder,
        activeMatch: activeMatch
          ? {
              id: activeMatch.id,
              format: activeMatch.format,
              teamA: activeMatch.teamA.map(sanitizeSnapshot),
              teamB: activeMatch.teamB.map(sanitizeSnapshot),
              startedAt: activeMatch.startedAt,
            }
          : null,
      };
    });

  const toSnapshots = (ids: readonly string[]): MatchPlayerSnapshot[] => {
    const snapshots: MatchPlayerSnapshot[] = [];
    for (const id of ids) {
      const player = playersById.get(id);
      if (!player) {
        continue;
      }
      const level = getPlayerSportLevel(player, session.sportId);
      snapshots.push({
        id: player.id,
        name: player.name,
        level: level ?? 1,
      });
    }
    return snapshots;
  };

  const upNext: LiveDisplayQueueItem[] = queuedItems.map((item) => ({
    id: item.id,
    position: item.position,
    kind: item.kind,
    format: item.format,
    skillBandLabel: item.skillBandLabel,
    skillBandMin: item.skillBandMin,
    skillBandMax: item.skillBandMax,
    teamA: toSnapshots(item.teamAPlayerIds),
    teamB: toSnapshots(item.teamBPlayerIds),
    isReady: isStackReady(item),
  }));

  const waitingPool = sortWaitingPool(board.sessionPlayers, busyPlayerIds);
  const waitingOrder: LiveDisplayWaitingPlayer[] = [];
  for (const sp of waitingPool) {
    const player = playersById.get(sp.playerId);
    if (!player) {
      continue;
    }
    waitingOrder.push({
      id: player.id,
      name: player.name,
      level: getPlayerSportLevel(player, session.sportId),
      gamesPlayed: sp.gamesPlayed,
      waitSince: sp.waitSince,
      deferPriority: sp.deferPriority,
    });
  }

  return {
    shareCode: session.shareCode,
    clubName: board.clubName,
    sessionName: session.name,
    sportId: session.sportId,
    queueMode: session.queueMode,
    status: session.status,
    levelScale: board.levelScale,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    courts,
    upNext,
    waitingOrder,
    updatedAt: now,
  };
}

/** Load a club-scoped `SessionBoardState` using the provided DB or transaction executor. */
export async function loadSessionBoard(
  executor: DbExecutor,
  clubId: string,
  sessionId: string,
): Promise<SessionBoardState | null> {
  const [sessionRow] = await executor
    .select({
      session: queueSessions,
      clubName: clubs.name,
      levelScale: clubs.levelScale,
    })
    .from(queueSessions)
    .innerJoin(clubs, eq(clubs.id, queueSessions.clubId))
    .where(and(eq(queueSessions.id, sessionId), eq(queueSessions.clubId, clubId)));

  if (!sessionRow) {
    return null;
  }

  const [courtRows, queueItemRows, sessionPlayerRows, activeMatchRows, recentMatchRows] =
    await Promise.all([
      executor
        .select()
        .from(sessionCourts)
        .where(eq(sessionCourts.sessionId, sessionId))
        .orderBy(asc(sessionCourts.sortOrder), asc(sessionCourts.name)),
      executor
        .select()
        .from(queueItems)
        .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued')))
        .orderBy(asc(queueItems.position), asc(queueItems.createdAt)),
      executor
        .select()
        .from(sessionPlayers)
        .where(eq(sessionPlayers.sessionId, sessionId)),
      executor
        .select()
        .from(matches)
        .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
      executor
        .select()
        .from(matches)
        .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'completed')))
        .orderBy(desc(matches.finishedAt), desc(matches.startedAt))
        .limit(RECENT_MATCHES_LIMIT),
    ]);

  const playerIdSet = new Set<string>();
  for (const row of sessionPlayerRows) {
    playerIdSet.add(row.playerId);
  }
  for (const row of queueItemRows) {
    for (const id of row.teamAPlayerIds) {
      playerIdSet.add(id);
    }
    for (const id of row.teamBPlayerIds) {
      playerIdSet.add(id);
    }
  }

  const playerIds = [...playerIdSet];
  let mappedPlayers: Player[] = [];
  if (playerIds.length > 0) {
    const [playerRows, levelRows] = await Promise.all([
      executor
        .select()
        .from(players)
        .where(and(eq(players.clubId, clubId), inArray(players.id, playerIds))),
      executor
        .select()
        .from(playerSportLevels)
        .where(inArray(playerSportLevels.playerId, playerIds)),
    ]);

    const levelsByPlayerId = new Map<string, Record<string, SkillTier>>();
    for (const row of levelRows) {
      const existing = levelsByPlayerId.get(row.playerId) ?? {};
      existing[row.sportId] = row.level;
      levelsByPlayerId.set(row.playerId, existing);
    }

    mappedPlayers = playerRows.map((row) => ({
      id: row.id,
      clubId: row.clubId,
      name: row.name,
      gender: row.gender,
      defaultActive: row.defaultActive,
      archived: row.archived,
      sportLevels: levelsByPlayerId.get(row.id) ?? {},
      createdAt: row.createdAt.getTime(),
      updatedAt: row.updatedAt.getTime(),
    }));
  }

  return {
    session: mapQueueSessionRow(sessionRow.session),
    clubName: sessionRow.clubName,
    levelScale: sessionRow.levelScale,
    courts: courtRows.map(mapSessionCourtRow),
    activeMatches: activeMatchRows.map(mapMatchRow),
    queueItems: queueItemRows.map(mapQueueItemRow),
    sessionPlayers: sessionPlayerRows.map(mapSessionPlayerRow),
    players: mappedPlayers,
    recentMatches: recentMatchRows.map(mapMatchRow),
  };
}

/** Repository for multi-tenant queueing sessions and sanitized public live projections. */
export const sessionsRepo = {
  /** List all sessions belonging to `clubId`, newest first. */
  async listClubSessions(clubId: string): Promise<QueueSession[]> {
    const rows = await db
      .select()
      .from(queueSessions)
      .where(eq(queueSessions.clubId, clubId))
      .orderBy(desc(queueSessions.startedAt), desc(queueSessions.createdAt));
    return rows.map(mapQueueSessionRow);
  },

  /** Load full authenticated board state for a session owned by `clubId`, or `null`. */
  async getSessionBoard(
    clubId: string,
    sessionId: string,
  ): Promise<SessionBoardState | null> {
    return loadSessionBoard(db, clubId, sessionId);
  },

  /**
   * Create a new queueing session, its courts, and optional initial session roster
   * atomically, emitting a `session_update` notification on commit.
   */
  async createSessionWithCourts(
    clubId: string,
    input: CreateSessionInput,
  ): Promise<SessionBoardState> {
    const sportDef = getSportDefinition(input.sportId);
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new QueueValidationError('Session name is required');
    }
    if (!input.courts || input.courts.length < 1) {
      throw new QueueValidationError('At least one court is required to start a session');
    }

    const normalizedCourts = input.courts.map((court, index) => {
      const courtName = court.name.trim();
      if (!courtName) {
        throw new QueueValidationError(`Court #${index + 1} name is required`);
      }
      const skillBandMin = court.skillBandMin ?? null;
      const skillBandMax = court.skillBandMax ?? null;
      assertValidSkillBandPin(skillBandMin, skillBandMax);
      return {
        name: courtName,
        format: court.format ?? sportDef.defaultFormat,
        skillBandMin,
        skillBandMax,
        sortOrder: index,
      };
    });

    const dedupedPlayers = new Map<string, CreateSessionPlayerInput>();
    for (const p of input.initialPlayers ?? []) {
      if (p.level !== undefined) {
        assertValidSkillTier(p.level);
      }
      dedupedPlayers.set(p.playerId, p);
    }

    const queueMode = input.queueMode ?? sportDef.defaultQueueMode;
    const now = new Date();

    for (let attempt = 0; attempt < MAX_SHARE_CODE_ATTEMPTS; attempt += 1) {
      const shareCode = generateShareCode();
      try {
        return await db.transaction(async (tx) => {
          const [clubRow] = await tx
            .select({ id: clubs.id })
            .from(clubs)
            .where(eq(clubs.id, clubId));
          if (!clubRow) {
            throw new NotFoundError('Club not found');
          }

          const [createdSession] = await tx
            .insert(queueSessions)
            .values({
              clubId,
              sportId: sportDef.id,
              name: trimmedName,
              queueMode,
              status: 'active',
              shareCode,
              startedAt: now,
            })
            .returning();

          await tx.insert(sessionCourts).values(
            normalizedCourts.map((court) => ({
              sessionId: createdSession.id,
              name: court.name,
              format: court.format,
              skillBandMin: court.skillBandMin,
              skillBandMax: court.skillBandMax,
              sortOrder: court.sortOrder,
            })),
          );

          if (dedupedPlayers.size > 0) {
            const playerIds = [...dedupedPlayers.keys()];
            const ownedPlayers = await tx
              .select({ id: players.id })
              .from(players)
              .where(and(eq(players.clubId, clubId), inArray(players.id, playerIds)));
            if (ownedPlayers.length !== playerIds.length) {
              throw new NotFoundError('One or more selected players do not belong to this club');
            }

            const levelUpserts: {
              playerId: string;
              sportId: SportId;
              level: SkillTier;
              updatedAt: Date;
            }[] = [];
            const sessionPlayerValues = playerIds.map((playerId) => {
              const entry = dedupedPlayers.get(playerId)!;
              if (entry.level !== undefined) {
                levelUpserts.push({
                  playerId,
                  sportId: sportDef.id,
                  level: entry.level,
                  updatedAt: now,
                });
              }
              return {
                sessionId: createdSession.id,
                playerId,
                status: entry.status ?? 'active',
                gamesPlayed: 0,
                queueGamesOffset: 0,
                wins: 0,
                waitSince: now,
                deferPriority: null,
              };
            });

            if (levelUpserts.length > 0) {
              for (const row of levelUpserts) {
                await tx
                  .insert(playerSportLevels)
                  .values(row)
                  .onConflictDoUpdate({
                    target: [playerSportLevels.playerId, playerSportLevels.sportId],
                    set: { level: row.level, updatedAt: now },
                  });
              }
            }

            await tx.insert(sessionPlayers).values(sessionPlayerValues);
          }

          await notifySessionUpdate(tx, createdSession.shareCode);
          const board = await loadSessionBoard(tx, clubId, createdSession.id);
          if (!board) {
            throw new NotFoundError('Session not found after creation');
          }
          return board;
        });
      } catch (error) {
        const isShareCodeCollision =
          getPgErrorCode(error) === '23505' &&
          (getPgConstraintName(error)?.includes('share_code') ?? false);
        if (isShareCodeCollision && attempt < MAX_SHARE_CODE_ATTEMPTS - 1) {
          continue;
        }
        throw error;
      }
    }

    throw new ConflictError('Failed to allocate a unique session share code', '23505');
  },

  /**
   * End an active session belonging to `clubId`, preserving history and notifying
   * live display subscribers so the banner transitions to "Session Ended".
   */
  async endSession(
    clubId: string,
    sessionId: string,
  ): Promise<SessionBoardState> {
    return db.transaction(async (tx) => {
      const [sessionRow] = await tx
        .select()
        .from(queueSessions)
        .where(and(eq(queueSessions.id, sessionId), eq(queueSessions.clubId, clubId)))
        .for('update');

      if (!sessionRow) {
        throw new NotFoundError('Session not found');
      }

      if (sessionRow.status !== 'completed') {
        await tx
          .update(queueSessions)
          .set({
            status: 'completed',
            endedAt: sessionRow.endedAt ?? new Date(),
          })
          .where(eq(queueSessions.id, sessionId));
      }

      await notifySessionUpdate(tx, sessionRow.shareCode);
      const board = await loadSessionBoard(tx, clubId, sessionId);
      if (!board) {
        throw new NotFoundError('Session not found');
      }
      return board;
    });
  },

  /**
   * Public zero-login lookup by share code. Returns only the sanitized
   * `LiveDisplayProjection` or `null` when the share code does not exist.
   */
  async getPublicLiveProjection(
    shareCode: string,
  ): Promise<LiveDisplayProjection | null> {
    const normalized = shareCode.trim().toUpperCase();
    if (!normalized) {
      return null;
    }

    const [sessionRow] = await db
      .select({
        id: queueSessions.id,
        clubId: queueSessions.clubId,
      })
      .from(queueSessions)
      .where(eq(queueSessions.shareCode, normalized));

    if (!sessionRow) {
      return null;
    }

    const board = await loadSessionBoard(db, sessionRow.clubId, sessionRow.id);
    if (!board) {
      return null;
    }
    return buildLiveDisplayProjection(board);
  },
};

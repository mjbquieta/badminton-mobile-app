import {
  StackValidationError,
  SwapValidationError,
  addPaddleToStack,
  applySwapAndDisposition,
  computeLatecomerOffset,
  findNextCompatibleQueueItem,
  getRequiredPlayerCount,
  getSportDefinition,
  isStackReady,
  splitStackIntoTeams,
  suggestMatch,
} from '@matchly/core';
import type {
  Gender,
  MatchFormat,
  MatchPlayerSnapshot,
  QueueItem,
  QueueItemKind,
  SessionBoardState,
  SessionPlayer,
  SessionPlayerAvailability,
  SkillTier,
  SportId,
  SwapDisposition,
} from '@matchly/types';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../client';
import { notifySessionUpdate } from '../realtime/notify';
import {
  matches,
  players,
  playerSportLevels,
  queueItems,
  queueSessions,
  sessionCourts,
  sessionPlayers,
} from '../schema';
import {
  type DbExecutor,
  NotFoundError,
  QueueValidationError,
  assertValidSkillBandPin,
  assertValidSkillTier,
  loadSessionBoard,
  mapMatchRow,
  mapQueueItemRow,
  mapSessionCourtRow,
  mapSessionPlayerRow,
} from './sessions';

/** Input payload for adding a walk-in player mid-session (saves to club roster and checks into session). */
export interface WalkInPlayerInput {
  name: string;
  gender: Gender;
  level: SkillTier;
  status?: SessionPlayerAvailability;
}

/** Input payload for adding a court to an existing live session. */
export interface AddSessionCourtInput {
  name: string;
  format?: MatchFormat;
  skillBandMin?: SkillTier | null;
  skillBandMax?: SkillTier | null;
}

/** Partial update payload for editing a court mid-session. */
export interface UpdateSessionCourtPatch {
  name?: string;
  format?: MatchFormat;
  skillBandMin?: SkillTier | null;
  skillBandMax?: SkillTier | null;
  sortOrder?: number;
}

/** Input payload for auto-suggesting the next balanced match or paddle stack. */
export interface SuggestNextQueueItemInput {
  format?: MatchFormat;
  skillBandMin: SkillTier;
  skillBandMax: SkillTier;
  skillBandLabel: string;
  kind?: QueueItemKind;
}

/** Input payload for manually creating a queued match or (optionally partial) paddle stack. */
export interface CreateManualQueueItemInput {
  kind?: QueueItemKind;
  format?: MatchFormat;
  skillBandLabel: string;
  skillBandMin: SkillTier;
  skillBandMax: SkillTier;
  teamAPlayerIds?: string[];
  teamBPlayerIds?: string[];
}

/** Input payload for swapping or removing a player from a queued item with mandatory disposition. */
export interface SwapQueuePlayerInput {
  targetQueueItemId: string;
  removedPlayerId: string;
  replacementPlayerId: string | null;
  disposition: SwapDisposition;
}

/** Input payload for promoting a ready queue item onto an open court. */
export interface PromoteQueueItemInput {
  courtId: string;
  queueItemId?: string;
}

/** Input payload for finishing an active match on a court. */
export interface FinishCourtMatchInput {
  courtId: string;
  scoreA?: number | null;
  scoreB?: number | null;
  winner?: 'A' | 'B' | null;
}

/**
 * Guard helper enforcing live queue eligibility invariants:
 * - No duplicate player IDs in the request
 * - Every player must belong to `sessionPlayers`
 * - No `away` players
 * - No players already present in `busyPlayerIds` (on court or in another active queued item)
 */
export function assertPlayersAvailableForQueue(
  playerIds: readonly string[],
  currentSessionPlayers: readonly SessionPlayer[],
  busyPlayerIds: ReadonlySet<string>,
): void {
  const byId = new Map<string, SessionPlayer>();
  for (const sp of currentSessionPlayers) {
    byId.set(sp.playerId, sp);
  }

  const seen = new Set<string>();
  for (const playerId of playerIds) {
    if (seen.has(playerId)) {
      throw new QueueValidationError(`Duplicate player "${playerId}" in queue request`);
    }
    seen.add(playerId);

    const sp = byId.get(playerId);
    if (!sp) {
      throw new QueueValidationError(`Player "${playerId}" is not checked into this session`);
    }
    if (sp.status === 'away') {
      throw new QueueValidationError(`Player "${playerId}" is marked away and cannot be queued`);
    }
    if (busyPlayerIds.has(playerId)) {
      throw new QueueValidationError(
        `Player "${playerId}" is already on court or in another queued item`,
      );
    }
  }
}

function collectOnCourtPlayerIds(
  activeMatchRows: readonly (typeof matches.$inferSelect)[],
): Set<string> {
  const ids = new Set<string>();
  for (const match of activeMatchRows) {
    if (match.status !== 'in_progress') {
      continue;
    }
    for (const p of match.teamA) {
      ids.add(p.id);
    }
    for (const p of match.teamB) {
      ids.add(p.id);
    }
  }
  return ids;
}

function collectQueuedPlayerIds(
  items: readonly QueueItem[],
  excludeItemId?: string,
): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.status !== 'queued' || item.id === excludeItemId) {
      continue;
    }
    for (const id of item.teamAPlayerIds) {
      ids.add(id);
    }
    for (const id of item.teamBPlayerIds) {
      ids.add(id);
    }
  }
  return ids;
}

function unionSets(a: ReadonlySet<string>, b: ReadonlySet<string>): Set<string> {
  const combined = new Set<string>(a);
  for (const id of b) {
    combined.add(id);
  }
  return combined;
}

async function loadSportLevelsForSession(
  executor: DbExecutor,
  playerIds: readonly string[],
  sportId: SportId,
): Promise<Record<string, SkillTier>> {
  const map: Record<string, SkillTier> = {};
  if (playerIds.length === 0) {
    return map;
  }
  const rows = await executor
    .select({
      playerId: playerSportLevels.playerId,
      level: playerSportLevels.level,
    })
    .from(playerSportLevels)
    .where(
      and(
        eq(playerSportLevels.sportId, sportId),
        inArray(playerSportLevels.playerId, [...playerIds]),
      ),
    );
  for (const row of rows) {
    map[row.playerId] = row.level;
  }
  return map;
}

async function reindexQueuedItems(
  executor: DbExecutor,
  sessionId: string,
): Promise<void> {
  const remaining = await executor
    .select()
    .from(queueItems)
    .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued')))
    .orderBy(asc(queueItems.position), asc(queueItems.createdAt));

  for (let i = 0; i < remaining.length; i += 1) {
    if (remaining[i].position !== i) {
      await executor
        .update(queueItems)
        .set({ position: i })
        .where(eq(queueItems.id, remaining[i].id));
    }
  }
}

async function withOwnedActiveSession(
  clubId: string,
  sessionId: string,
  handler: (
    tx: DbExecutor,
    session: typeof queueSessions.$inferSelect,
  ) => Promise<void>,
): Promise<SessionBoardState> {
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(queueSessions)
      .where(and(eq(queueSessions.id, sessionId), eq(queueSessions.clubId, clubId)))
      .for('update');

    if (!session) {
      throw new NotFoundError('Session not found');
    }
    if (session.status !== 'active') {
      throw new QueueValidationError('Cannot modify a completed session');
    }

    await handler(tx, session);
    await notifySessionUpdate(tx, session.shareCode);

    const board = await loadSessionBoard(tx, clubId, sessionId);
    if (!board) {
      throw new NotFoundError('Session not found');
    }
    return board;
  });
}

function stringArraysEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function assertNonNegativeIntScore(
  score: number | null | undefined,
  label: string,
): number | null {
  if (score === null || score === undefined) {
    return null;
  }
  if (!Number.isInteger(score) || score < 0) {
    throw new QueueValidationError(`${label} must be a non-negative integer`);
  }
  return score;
}

/**
 * Transactional repository for all QueueMaster mutations on a live session.
 * Every method verifies `session.clubId === clubId` under a row-level session lock,
 * delegates fairness/swap/suggest/stacking logic to `@matchly/core`, and emits
 * `pg_notify('session_update', session.shareCode)` inside the transaction.
 */
export const queueActionsRepo = {
  /** Save a walk-in player to the club roster and check them into the live session with latecomer fairness offset. */
  async addWalkInPlayer(
    clubId: string,
    sessionId: string,
    input: WalkInPlayerInput,
  ): Promise<SessionBoardState> {
    const name = input.name.trim();
    if (!name) {
      throw new QueueValidationError('Player name is required');
    }
    if (input.gender !== 'MALE' && input.gender !== 'FEMALE') {
      throw new QueueValidationError(`Invalid gender "${input.gender}"`);
    }
    assertValidSkillTier(input.level);
    const status: SessionPlayerAvailability = input.status ?? 'active';

    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const existingRows = await tx
        .select()
        .from(sessionPlayers)
        .where(eq(sessionPlayers.sessionId, sessionId));
      const existingMapped = existingRows.map(mapSessionPlayerRow);
      const now = new Date();

      const queueGamesOffset =
        status === 'active' ? computeLatecomerOffset(0, existingMapped) : 0;

      const [createdPlayer] = await tx
        .insert(players)
        .values({
          clubId,
          name,
          gender: input.gender,
          defaultActive: true,
          archived: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      await tx.insert(playerSportLevels).values({
        playerId: createdPlayer.id,
        sportId: session.sportId,
        level: input.level,
        updatedAt: now,
      });

      await tx.insert(sessionPlayers).values({
        sessionId,
        playerId: createdPlayer.id,
        status,
        gamesPlayed: 0,
        queueGamesOffset,
        wins: 0,
        waitSince: now,
        deferPriority: null,
      });
    });
  },

  /** Toggle a checked-in session player between `active` and `away` using latecomer offset rules on return. */
  async toggleSessionPlayerStatus(
    clubId: string,
    sessionId: string,
    playerId: string,
    status: SessionPlayerAvailability,
  ): Promise<SessionBoardState> {
    if (status !== 'active' && status !== 'away') {
      throw new QueueValidationError(
        `Invalid session player status "${String(status)}"; expected "active" or "away"`,
      );
    }

    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const allRows = await tx
        .select()
        .from(sessionPlayers)
        .where(eq(sessionPlayers.sessionId, sessionId));
      const targetRow = allRows.find((r) => r.playerId === playerId);
      if (!targetRow) {
        throw new NotFoundError('Player is not checked into this session');
      }

      if (targetRow.status === status) {
        return;
      }

      if (status === 'away') {
        const [activeMatchRows, queuedRows] = await Promise.all([
          tx
            .select()
            .from(matches)
            .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
          tx
            .select()
            .from(queueItems)
            .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued'))),
        ]);
        const onCourtIds = collectOnCourtPlayerIds(activeMatchRows);
        if (onCourtIds.has(playerId)) {
          throw new QueueValidationError(
            'Cannot mark a player away while they are currently on court',
          );
        }
        const queuedIds = collectQueuedPlayerIds(queuedRows.map(mapQueueItemRow));
        if (queuedIds.has(playerId)) {
          throw new QueueValidationError(
            'Player is currently in the queue; use the swap confirmation flow to mark them away',
          );
        }

        await tx
          .update(sessionPlayers)
          .set({ status: 'away', deferPriority: null })
          .where(
            and(
              eq(sessionPlayers.sessionId, sessionId),
              eq(sessionPlayers.playerId, playerId),
            ),
          );
        return;
      }

      const otherActive = allRows
        .filter((r) => r.playerId !== playerId)
        .map(mapSessionPlayerRow);
      const nextOffset = computeLatecomerOffset(targetRow.gamesPlayed, otherActive);

      await tx
        .update(sessionPlayers)
        .set({
          status: 'active',
          queueGamesOffset: nextOffset,
          waitSince: new Date(),
          deferPriority: null,
        })
        .where(
          and(
            eq(sessionPlayers.sessionId, sessionId),
            eq(sessionPlayers.playerId, playerId),
          ),
        );
    });
  },

  /** Add a new court to an active session. */
  async addSessionCourt(
    clubId: string,
    sessionId: string,
    input: AddSessionCourtInput,
  ): Promise<SessionBoardState> {
    const name = input.name.trim();
    if (!name) {
      throw new QueueValidationError('Court name is required');
    }
    const skillBandMin = input.skillBandMin ?? null;
    const skillBandMax = input.skillBandMax ?? null;
    assertValidSkillBandPin(skillBandMin, skillBandMax);

    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const sportDef = getSportDefinition(session.sportId);
      const existingCourts = await tx
        .select({ sortOrder: sessionCourts.sortOrder })
        .from(sessionCourts)
        .where(eq(sessionCourts.sessionId, sessionId));
      const maxSortOrder = existingCourts.reduce(
        (max, c) => (c.sortOrder > max ? c.sortOrder : max),
        -1,
      );

      await tx.insert(sessionCourts).values({
        sessionId,
        name,
        format: input.format ?? sportDef.defaultFormat,
        skillBandMin,
        skillBandMax,
        sortOrder: maxSortOrder + 1,
      });
    });
  },

  /** Update a court's name, format (when idle), skill-band pin, or display order. */
  async updateSessionCourt(
    clubId: string,
    sessionId: string,
    courtId: string,
    patch: UpdateSessionCourtPatch,
  ): Promise<SessionBoardState> {
    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const [court] = await tx
        .select()
        .from(sessionCourts)
        .where(
          and(eq(sessionCourts.id, courtId), eq(sessionCourts.sessionId, sessionId)),
        );
      if (!court) {
        throw new NotFoundError('Court not found in this session');
      }

      const nextMin =
        patch.skillBandMin !== undefined ? patch.skillBandMin : court.skillBandMin;
      const nextMax =
        patch.skillBandMax !== undefined ? patch.skillBandMax : court.skillBandMax;
      assertValidSkillBandPin(nextMin, nextMax);

      const updates: Partial<typeof sessionCourts.$inferInsert> = {
        skillBandMin: nextMin,
        skillBandMax: nextMax,
      };

      if (patch.name !== undefined) {
        const trimmed = patch.name.trim();
        if (!trimmed) {
          throw new QueueValidationError('Court name cannot be empty');
        }
        updates.name = trimmed;
      }
      if (patch.format !== undefined) {
        if (court.activeMatchId !== null && patch.format !== court.format) {
          throw new QueueValidationError(
            'Cannot change a court format while a match is in progress',
          );
        }
        updates.format = patch.format;
      }
      if (patch.sortOrder !== undefined) {
        updates.sortOrder = patch.sortOrder;
      }

      await tx
        .update(sessionCourts)
        .set(updates)
        .where(eq(sessionCourts.id, courtId));
    });
  },

  /** Auto-suggest the next fairest balanced match or paddle stack and append it to the queue. */
  async suggestNextQueueItem(
    clubId: string,
    sessionId: string,
    input: SuggestNextQueueItemInput,
  ): Promise<SessionBoardState> {
    assertValidSkillTier(input.skillBandMin);
    assertValidSkillTier(input.skillBandMax);
    if (input.skillBandMin > input.skillBandMax) {
      throw new QueueValidationError('Skill-band min cannot exceed max');
    }
    const label = input.skillBandLabel.trim();
    if (!label) {
      throw new QueueValidationError('Skill-band label is required');
    }

    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const sportDef = getSportDefinition(session.sportId);
      const format = input.format ?? sportDef.defaultFormat;
      const kind: QueueItemKind =
        input.kind ?? (session.queueMode === 'paddle-stack' ? 'stack' : 'match');

      const [spRows, activeMatchRows, queuedRows, recentMatchRows] =
        await Promise.all([
          tx
            .select()
            .from(sessionPlayers)
            .where(eq(sessionPlayers.sessionId, sessionId)),
          tx
            .select()
            .from(matches)
            .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
          tx
            .select()
            .from(queueItems)
            .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued'))),
          tx
            .select()
            .from(matches)
            .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'completed')))
            .orderBy(desc(matches.finishedAt))
            .limit(50),
        ]);

      const mappedSessionPlayers = spRows.map(mapSessionPlayerRow);
      const mappedQueuedItems = queuedRows.map(mapQueueItemRow);
      const sportLevels = await loadSportLevelsForSession(
        tx,
        mappedSessionPlayers.map((p) => p.playerId),
        session.sportId,
      );

      const busyPlayerIds = unionSets(
        collectOnCourtPlayerIds(activeMatchRows),
        collectQueuedPlayerIds(mappedQueuedItems),
      );

      const suggestion = suggestMatch({
        sessionPlayers: mappedSessionPlayers,
        sportLevels,
        busyPlayerIds,
        recentMatches: recentMatchRows.map(mapMatchRow),
        format,
        bandMin: input.skillBandMin,
        bandMax: input.skillBandMax,
      });

      if (!suggestion) {
        throw new QueueValidationError(
          `Not enough eligible waiting players for a ${format} match in "${label}"`,
        );
      }

      const placedIds = [...suggestion.teamAPlayerIds, ...suggestion.teamBPlayerIds];
      assertPlayersAvailableForQueue(placedIds, mappedSessionPlayers, busyPlayerIds);

      const nextPosition = mappedQueuedItems.reduce(
        (max, item) => (item.position > max ? item.position : max),
        -1,
      ) + 1;

      await tx.insert(queueItems).values({
        sessionId,
        position: nextPosition,
        kind,
        format,
        skillBandLabel: label,
        skillBandMin: input.skillBandMin,
        skillBandMax: input.skillBandMax,
        teamAPlayerIds: suggestion.teamAPlayerIds,
        teamBPlayerIds: suggestion.teamBPlayerIds,
        status: 'queued',
      });

      await tx
        .update(sessionPlayers)
        .set({ deferPriority: null })
        .where(
          and(
            eq(sessionPlayers.sessionId, sessionId),
            inArray(sessionPlayers.playerId, placedIds),
          ),
        );
    });
  },

  /** Manually create a full queued match or an empty/partial/full paddle stack. */
  async createManualQueueItem(
    clubId: string,
    sessionId: string,
    input: CreateManualQueueItemInput,
  ): Promise<SessionBoardState> {
    assertValidSkillTier(input.skillBandMin);
    assertValidSkillTier(input.skillBandMax);
    if (input.skillBandMin > input.skillBandMax) {
      throw new QueueValidationError('Skill-band min cannot exceed max');
    }
    const label = input.skillBandLabel.trim();
    if (!label) {
      throw new QueueValidationError('Skill-band label is required');
    }

    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const sportDef = getSportDefinition(session.sportId);
      const format = input.format ?? sportDef.defaultFormat;
      const kind: QueueItemKind =
        input.kind ?? (session.queueMode === 'paddle-stack' ? 'stack' : 'match');
      const teamA = [...(input.teamAPlayerIds ?? [])];
      const teamB = [...(input.teamBPlayerIds ?? [])];
      const sideCapacity = getRequiredPlayerCount(format) / 2;

      if (kind === 'match') {
        if (teamA.length !== sideCapacity || teamB.length !== sideCapacity) {
          throw new QueueValidationError(
            `Manual ${format} match requires ${sideCapacity} player(s) per team`,
          );
        }
      } else if (teamA.length > sideCapacity || teamB.length > sideCapacity) {
        throw new QueueValidationError(
          `${format} paddle stack cannot exceed ${sideCapacity} player(s) per side`,
        );
      }

      const [spRows, activeMatchRows, queuedRows] = await Promise.all([
        tx
          .select()
          .from(sessionPlayers)
          .where(eq(sessionPlayers.sessionId, sessionId)),
        tx
          .select()
          .from(matches)
          .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
        tx
          .select()
          .from(queueItems)
          .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued'))),
      ]);

      const mappedSessionPlayers = spRows.map(mapSessionPlayerRow);
      const mappedQueuedItems = queuedRows.map(mapQueueItemRow);
      const allIds = [...teamA, ...teamB];

      if (allIds.length > 0) {
        const busyPlayerIds = unionSets(
          collectOnCourtPlayerIds(activeMatchRows),
          collectQueuedPlayerIds(mappedQueuedItems),
        );
        assertPlayersAvailableForQueue(allIds, mappedSessionPlayers, busyPlayerIds);
      }

      const nextPosition = mappedQueuedItems.reduce(
        (max, item) => (item.position > max ? item.position : max),
        -1,
      ) + 1;

      await tx.insert(queueItems).values({
        sessionId,
        position: nextPosition,
        kind,
        format,
        skillBandLabel: label,
        skillBandMin: input.skillBandMin,
        skillBandMax: input.skillBandMax,
        teamAPlayerIds: teamA,
        teamBPlayerIds: teamB,
        status: 'queued',
      });

      if (allIds.length > 0) {
        await tx
          .update(sessionPlayers)
          .set({ deferPriority: null })
          .where(
            and(
              eq(sessionPlayers.sessionId, sessionId),
              inArray(sessionPlayers.playerId, allIds),
            ),
          );
      }
    });
  },

  /** Drop an eligible waiting player's paddle into an open slot on a queued paddle stack. */
  async addPaddleToStackItem(
    clubId: string,
    sessionId: string,
    queueItemId: string,
    playerId: string,
  ): Promise<SessionBoardState> {
    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const [spRows, activeMatchRows, queuedRows] = await Promise.all([
        tx
          .select()
          .from(sessionPlayers)
          .where(eq(sessionPlayers.sessionId, sessionId)),
        tx
          .select()
          .from(matches)
          .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
        tx
          .select()
          .from(queueItems)
          .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued'))),
      ]);

      const mappedQueuedItems = queuedRows.map(mapQueueItemRow);
      const targetItem = mappedQueuedItems.find((item) => item.id === queueItemId);
      if (!targetItem) {
        throw new NotFoundError('Queued stack item not found in this session');
      }

      const mappedSessionPlayers = spRows.map(mapSessionPlayerRow);
      const busyPlayerIds = unionSets(
        collectOnCourtPlayerIds(activeMatchRows),
        collectQueuedPlayerIds(mappedQueuedItems),
      );
      assertPlayersAvailableForQueue([playerId], mappedSessionPlayers, busyPlayerIds);

      let updatedItem: QueueItem;
      try {
        updatedItem = addPaddleToStack(targetItem, playerId, busyPlayerIds);
      } catch (error) {
        if (error instanceof StackValidationError) {
          throw new QueueValidationError(error.message);
        }
        throw error;
      }

      await tx
        .update(queueItems)
        .set({
          teamAPlayerIds: updatedItem.teamAPlayerIds,
          teamBPlayerIds: updatedItem.teamBPlayerIds,
        })
        .where(eq(queueItems.id, targetItem.id));

      await tx
        .update(sessionPlayers)
        .set({ deferPriority: null })
        .where(
          and(
            eq(sessionPlayers.sessionId, sessionId),
            eq(sessionPlayers.playerId, playerId),
          ),
        );
    });
  },

  /** Reorder all active queued items in a session according to `orderedItemIds`. */
  async reorderQueueItems(
    clubId: string,
    sessionId: string,
    orderedItemIds: string[],
  ): Promise<SessionBoardState> {
    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const queuedRows = await tx
        .select({ id: queueItems.id })
        .from(queueItems)
        .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued')));

      const existingIds = new Set(queuedRows.map((r) => r.id));
      const uniqueInputIds = new Set(orderedItemIds);
      if (uniqueInputIds.size !== orderedItemIds.length) {
        throw new QueueValidationError('Duplicate queue item IDs in reorder request');
      }
      if (
        uniqueInputIds.size !== existingIds.size ||
        orderedItemIds.some((id) => !existingIds.has(id))
      ) {
        throw new QueueValidationError(
          'Reorder list must include every active queued item exactly once',
        );
      }

      for (let i = 0; i < orderedItemIds.length; i += 1) {
        await tx
          .update(queueItems)
          .set({ position: i })
          .where(
            and(
              eq(queueItems.id, orderedItemIds[i]),
              eq(queueItems.sessionId, sessionId),
            ),
          );
      }
    });
  },

  /** Cancel a queued item and compact the positions of remaining queued items. */
  async removeQueueItem(
    clubId: string,
    sessionId: string,
    queueItemId: string,
  ): Promise<SessionBoardState> {
    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const [item] = await tx
        .select()
        .from(queueItems)
        .where(and(eq(queueItems.id, queueItemId), eq(queueItems.sessionId, sessionId)));
      if (!item) {
        throw new NotFoundError('Queue item not found in this session');
      }
      if (item.status !== 'queued') {
        throw new QueueValidationError(
          `Cannot remove queue item with status "${item.status}"`,
        );
      }

      await tx
        .update(queueItems)
        .set({ status: 'cancelled' })
        .where(eq(queueItems.id, queueItemId));

      await reindexQueuedItems(tx, sessionId);
    });
  },

  /** Atomically execute the mandatory Swap Confirmation Flow ("Laurie flow") via `@matchly/core`. */
  async swapQueuePlayerWithDisposition(
    clubId: string,
    sessionId: string,
    input: SwapQueuePlayerInput,
  ): Promise<SessionBoardState> {
    if (
      input.disposition !== 'queue_next' &&
      input.disposition !== 'queue_last' &&
      input.disposition !== 'pause_away'
    ) {
      throw new QueueValidationError(
        `Invalid swap disposition "${String(input.disposition)}"; expected "queue_next", "queue_last", or "pause_away"`,
      );
    }

    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const [spRows, activeMatchRows, queuedRows] = await Promise.all([
        tx
          .select()
          .from(sessionPlayers)
          .where(eq(sessionPlayers.sessionId, sessionId)),
        tx
          .select()
          .from(matches)
          .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
        tx
          .select()
          .from(queueItems)
          .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued')))
          .orderBy(asc(queueItems.position), asc(queueItems.createdAt)),
      ]);

      const mappedQueuedItems = queuedRows.map(mapQueueItemRow);
      if (!mappedQueuedItems.some((item) => item.id === input.targetQueueItemId)) {
        throw new NotFoundError('Target queue item not found in this session');
      }

      const mappedSessionPlayers = spRows.map(mapSessionPlayerRow);
      const sportLevels = await loadSportLevelsForSession(
        tx,
        mappedSessionPlayers.map((p) => p.playerId),
        session.sportId,
      );
      const busyOnCourtIds = collectOnCourtPlayerIds(activeMatchRows);

      let result;
      try {
        result = applySwapAndDisposition({
          queueItems: mappedQueuedItems,
          sessionPlayers: mappedSessionPlayers,
          sportLevels,
          busyOnCourtIds,
          targetQueueItemId: input.targetQueueItemId,
          removedPlayerId: input.removedPlayerId,
          replacementPlayerId: input.replacementPlayerId,
          disposition: input.disposition,
          now: Date.now(),
        });
      } catch (error) {
        if (error instanceof SwapValidationError) {
          throw new QueueValidationError(error.message);
        }
        throw error;
      }

      const beforeItemsById = new Map(mappedQueuedItems.map((item) => [item.id, item]));
      for (const nextItem of result.queueItems) {
        const prev = beforeItemsById.get(nextItem.id);
        if (
          !prev ||
          !stringArraysEqual(prev.teamAPlayerIds, nextItem.teamAPlayerIds) ||
          !stringArraysEqual(prev.teamBPlayerIds, nextItem.teamBPlayerIds)
        ) {
          await tx
            .update(queueItems)
            .set({
              teamAPlayerIds: nextItem.teamAPlayerIds,
              teamBPlayerIds: nextItem.teamBPlayerIds,
            })
            .where(eq(queueItems.id, nextItem.id));
        }
      }

      const beforePlayersById = new Map(
        mappedSessionPlayers.map((sp) => [sp.playerId, sp]),
      );
      for (const nextSp of result.sessionPlayers) {
        const prev = beforePlayersById.get(nextSp.playerId);
        if (
          !prev ||
          prev.status !== nextSp.status ||
          prev.queueGamesOffset !== nextSp.queueGamesOffset ||
          prev.waitSince !== nextSp.waitSince ||
          prev.deferPriority !== nextSp.deferPriority
        ) {
          await tx
            .update(sessionPlayers)
            .set({
              status: nextSp.status,
              queueGamesOffset: nextSp.queueGamesOffset,
              waitSince: new Date(nextSp.waitSince),
              deferPriority: nextSp.deferPriority,
            })
            .where(
              and(
                eq(sessionPlayers.sessionId, sessionId),
                eq(sessionPlayers.playerId, nextSp.playerId),
              ),
            );
        }
      }
    });
  },

  /** Promote a ready queued match or paddle stack onto an open court, snapshotting players into `matches`. */
  async promoteQueueItemToCourt(
    clubId: string,
    sessionId: string,
    input: PromoteQueueItemInput,
  ): Promise<SessionBoardState> {
    return withOwnedActiveSession(clubId, sessionId, async (tx, session) => {
      const [courtRows, spRows, activeMatchRows, queuedRows] = await Promise.all([
        tx
          .select()
          .from(sessionCourts)
          .where(
            and(
              eq(sessionCourts.id, input.courtId),
              eq(sessionCourts.sessionId, sessionId),
            ),
          ),
        tx
          .select()
          .from(sessionPlayers)
          .where(eq(sessionPlayers.sessionId, sessionId)),
        tx
          .select()
          .from(matches)
          .where(and(eq(matches.sessionId, sessionId), eq(matches.status, 'in_progress'))),
        tx
          .select()
          .from(queueItems)
          .where(and(eq(queueItems.sessionId, sessionId), eq(queueItems.status, 'queued')))
          .orderBy(asc(queueItems.position), asc(queueItems.createdAt)),
      ]);

      const courtRow = courtRows[0];
      if (!courtRow) {
        throw new NotFoundError('Court not found in this session');
      }
      if (courtRow.activeMatchId !== null) {
        throw new QueueValidationError('Court already has an active match');
      }

      const mappedCourt = mapSessionCourtRow(courtRow);
      const mappedQueuedItems = queuedRows.map(mapQueueItemRow);
      let targetItem: QueueItem | null;

      if (input.queueItemId) {
        targetItem =
          mappedQueuedItems.find((item) => item.id === input.queueItemId) ?? null;
        if (!targetItem) {
          throw new NotFoundError('Queued item not found in this session');
        }
      } else {
        targetItem = findNextCompatibleQueueItem(mappedQueuedItems, mappedCourt);
        if (!targetItem) {
          throw new QueueValidationError(
            'No ready compatible queue item available for this court',
          );
        }
      }

      if (targetItem.format !== mappedCourt.format) {
        throw new QueueValidationError(
          `Queue item format (${targetItem.format}) does not match court format (${mappedCourt.format})`,
        );
      }
      if (!isStackReady(targetItem)) {
        throw new QueueValidationError('Queue item is not full and cannot start yet');
      }

      const mappedSessionPlayers = spRows.map(mapSessionPlayerRow);
      const allIds = [...targetItem.teamAPlayerIds, ...targetItem.teamBPlayerIds];
      const busyIds = unionSets(
        collectOnCourtPlayerIds(activeMatchRows),
        collectQueuedPlayerIds(mappedQueuedItems, targetItem.id),
      );
      assertPlayersAvailableForQueue(allIds, mappedSessionPlayers, busyIds);

      const [playerRows, sportLevels] = await Promise.all([
        tx
          .select({ id: players.id, name: players.name })
          .from(players)
          .where(and(eq(players.clubId, clubId), inArray(players.id, allIds))),
        loadSportLevelsForSession(tx, allIds, session.sportId),
      ]);
      const namesById = new Map(playerRows.map((p) => [p.id, p.name]));

      let teamAIds = targetItem.teamAPlayerIds;
      let teamBIds = targetItem.teamBPlayerIds;
      if (targetItem.kind === 'stack') {
        const split = splitStackIntoTeams(allIds, sportLevels, targetItem.format);
        teamAIds = split.teamAPlayerIds;
        teamBIds = split.teamBPlayerIds;
      }

      const toSnapshots = (ids: readonly string[]): MatchPlayerSnapshot[] =>
        ids.map((id) => {
          const playerName = namesById.get(id);
          if (!playerName) {
            throw new NotFoundError(`Player "${id}" not found in club roster`);
          }
          const level: SkillTier | null = Object.prototype.hasOwnProperty.call(
            sportLevels,
            id,
          )
            ? sportLevels[id]
            : null;
          return { id, name: playerName, level };
        });

      const now = new Date();
      const [createdMatch] = await tx
        .insert(matches)
        .values({
          sessionId,
          clubId,
          sportId: session.sportId,
          courtId: mappedCourt.id,
          courtNameSnapshot: mappedCourt.name,
          format: targetItem.format,
          teamA: toSnapshots(teamAIds),
          teamB: toSnapshots(teamBIds),
          status: 'in_progress',
          startedAt: now,
        })
        .returning();

      await tx
        .update(sessionCourts)
        .set({ activeMatchId: createdMatch.id })
        .where(eq(sessionCourts.id, mappedCourt.id));

      await tx
        .update(queueItems)
        .set({ status: 'promoted' })
        .where(eq(queueItems.id, targetItem.id));

      await tx
        .update(sessionPlayers)
        .set({ deferPriority: null })
        .where(
          and(
            eq(sessionPlayers.sessionId, sessionId),
            inArray(sessionPlayers.playerId, allIds),
          ),
        );

      await reindexQueuedItems(tx, sessionId);
    });
  },

  /**
   * Finish an active match on a court (scores and winner are optional for fast turnover),
   * increment player stats atomically, reset `waitSince`, clear `deferPriority`, and free the court.
   */
  async finishCourtMatch(
    clubId: string,
    sessionId: string,
    input: FinishCourtMatchInput,
  ): Promise<SessionBoardState> {
    const scoreA = assertNonNegativeIntScore(input.scoreA, 'scoreA');
    const scoreB = assertNonNegativeIntScore(input.scoreB, 'scoreB');
    const winner = input.winner ?? null;
    if (winner !== null && winner !== 'A' && winner !== 'B') {
      throw new QueueValidationError(`Invalid winner "${winner}"; expected "A", "B", or null`);
    }

    return withOwnedActiveSession(clubId, sessionId, async (tx) => {
      const [court] = await tx
        .select()
        .from(sessionCourts)
        .where(
          and(
            eq(sessionCourts.id, input.courtId),
            eq(sessionCourts.sessionId, sessionId),
          ),
        );
      if (!court) {
        throw new NotFoundError('Court not found in this session');
      }
      if (!court.activeMatchId) {
        throw new QueueValidationError('Court has no active match to finish');
      }

      const [activeMatch] = await tx
        .select()
        .from(matches)
        .where(
          and(
            eq(matches.id, court.activeMatchId),
            eq(matches.sessionId, sessionId),
            eq(matches.clubId, clubId),
          ),
        );
      if (!activeMatch || activeMatch.status !== 'in_progress') {
        throw new QueueValidationError('Active match record not found or already finished');
      }

      const now = new Date();
      await tx
        .update(matches)
        .set({
          scoreA,
          scoreB,
          winner,
          status: 'completed',
          finishedAt: now,
        })
        .where(eq(matches.id, activeMatch.id));

      await tx
        .update(sessionCourts)
        .set({ activeMatchId: null })
        .where(eq(sessionCourts.id, court.id));

      const teamAIds = activeMatch.teamA.map((p) => p.id);
      const teamBIds = activeMatch.teamB.map((p) => p.id);

      if (teamAIds.length > 0) {
        await tx
          .update(sessionPlayers)
          .set({
            gamesPlayed: sql`${sessionPlayers.gamesPlayed} + 1`,
            wins:
              winner === 'A'
                ? sql`${sessionPlayers.wins} + 1`
                : sessionPlayers.wins,
            waitSince: now,
            deferPriority: null,
          })
          .where(
            and(
              eq(sessionPlayers.sessionId, sessionId),
              inArray(sessionPlayers.playerId, teamAIds),
            ),
          );
      }

      if (teamBIds.length > 0) {
        await tx
          .update(sessionPlayers)
          .set({
            gamesPlayed: sql`${sessionPlayers.gamesPlayed} + 1`,
            wins:
              winner === 'B'
                ? sql`${sessionPlayers.wins} + 1`
                : sessionPlayers.wins,
            waitSince: now,
            deferPriority: null,
          })
          .where(
            and(
              eq(sessionPlayers.sessionId, sessionId),
              inArray(sessionPlayers.playerId, teamBIds),
            ),
          );
      }
    });
  },
};

import { UnknownSportError, getSportDefinition } from '@matchly/core';
import type { Gender, Player, SkillTier, SportId } from '@matchly/types';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../client';
import { players, playerSportLevels } from '../schema';
import {
  type DbExecutor,
  QueueValidationError,
  assertValidSkillTier,
} from './sessions';

/** Optional filtering flags when listing a club roster. */
export interface ListClubPlayersOptions {
  includeArchived?: boolean;
}

/** Input payload for adding a player to a club roster. */
export interface CreatePlayerInput {
  name: string;
  gender: Gender;
  defaultActive?: boolean;
  sportLevels?: Record<string, SkillTier>;
}

/** Partial update payload for editing a club player and/or per-sport skill ratings. */
export interface UpdatePlayerPatch {
  name?: string;
  gender?: Gender;
  defaultActive?: boolean;
  archived?: boolean;
  sportLevels?: Record<string, SkillTier>;
}

/** Row input for bulk-importing players with a rating for a specific sport. */
export interface BulkImportPlayerRow {
  name: string;
  gender: Gender;
  level: SkillTier;
  defaultActive?: boolean;
}

function assertValidGender(gender: string): asserts gender is Gender {
  if (gender !== 'MALE' && gender !== 'FEMALE') {
    throw new QueueValidationError(`Invalid gender "${gender}"; expected MALE or FEMALE`);
  }
}

function validateSportLevels(
  sportLevels: Record<string, SkillTier>,
): [SportId, SkillTier][] {
  const entries = Object.entries(sportLevels);
  for (const [sportId, level] of entries) {
    try {
      getSportDefinition(sportId);
    } catch (error) {
      if (error instanceof UnknownSportError) {
        throw new QueueValidationError(error.message);
      }
      throw error;
    }
    assertValidSkillTier(level);
  }
  return entries;
}

async function loadSportLevelsByPlayerIds(
  executor: DbExecutor,
  playerIds: readonly string[],
): Promise<Map<string, Record<string, SkillTier>>> {
  const map = new Map<string, Record<string, SkillTier>>();
  if (playerIds.length === 0) {
    return map;
  }

  const rows = await executor
    .select()
    .from(playerSportLevels)
    .where(inArray(playerSportLevels.playerId, [...playerIds]));

  for (const row of rows) {
    const existing = map.get(row.playerId) ?? {};
    existing[row.sportId] = row.level;
    map.set(row.playerId, existing);
  }
  return map;
}

function mapPlayerRow(
  row: typeof players.$inferSelect,
  sportLevels: Record<string, SkillTier>,
): Player {
  return {
    id: row.id,
    clubId: row.clubId,
    name: row.name,
    gender: row.gender,
    defaultActive: row.defaultActive,
    archived: row.archived,
    sportLevels,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

/** Repository for multi-sport club rosters scoped strictly by `clubId`. */
export const playersRepo = {
  /** List players belonging to `clubId`, excluding archived players unless requested. */
  async listClubPlayers(
    clubId: string,
    options: ListClubPlayersOptions = {},
  ): Promise<Player[]> {
    const condition = options.includeArchived
      ? eq(players.clubId, clubId)
      : and(eq(players.clubId, clubId), eq(players.archived, false));

    const rows = await db
      .select()
      .from(players)
      .where(condition)
      .orderBy(asc(players.name));

    const levelsMap = await loadSportLevelsByPlayerIds(
      db,
      rows.map((r) => r.id),
    );
    return rows.map((row) => mapPlayerRow(row, levelsMap.get(row.id) ?? {}));
  },

  /** Create a club player and any initial per-sport skill ratings atomically. */
  async createPlayer(clubId: string, input: CreatePlayerInput): Promise<Player> {
    const name = input.name.trim();
    if (!name) {
      throw new QueueValidationError('Player name is required');
    }
    assertValidGender(input.gender);
    const levelEntries = validateSportLevels(input.sportLevels ?? {});
    const now = new Date();

    return db.transaction(async (tx) => {
      const [created] = await tx
        .insert(players)
        .values({
          clubId,
          name,
          gender: input.gender,
          defaultActive: input.defaultActive ?? true,
          archived: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const sportLevels: Record<string, SkillTier> = {};
      if (levelEntries.length > 0) {
        await tx.insert(playerSportLevels).values(
          levelEntries.map(([sportId, level]) => ({
            playerId: created.id,
            sportId,
            level,
            updatedAt: now,
          })),
        );
        for (const [sportId, level] of levelEntries) {
          sportLevels[sportId] = level;
        }
      }

      return mapPlayerRow(created, sportLevels);
    });
  },

  /**
   * Update a player owned by `clubId`, upserting only provided sport levels.
   * Returns `null` when the player does not exist or belongs to another club.
   */
  async updatePlayer(
    clubId: string,
    playerId: string,
    patch: UpdatePlayerPatch,
  ): Promise<Player | null> {
    const updates: Partial<typeof players.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new QueueValidationError('Player name cannot be empty');
      }
      updates.name = trimmed;
    }
    if (patch.gender !== undefined) {
      assertValidGender(patch.gender);
      updates.gender = patch.gender;
    }
    if (patch.defaultActive !== undefined) {
      updates.defaultActive = patch.defaultActive;
    }
    if (patch.archived !== undefined) {
      updates.archived = patch.archived;
    }

    const levelEntries =
      patch.sportLevels !== undefined
        ? validateSportLevels(patch.sportLevels)
        : [];
    const now = new Date();

    return db.transaction(async (tx) => {
      const [updated] = await tx
        .update(players)
        .set(updates)
        .where(and(eq(players.id, playerId), eq(players.clubId, clubId)))
        .returning();

      if (!updated) {
        return null;
      }

      for (const [sportId, level] of levelEntries) {
        await tx
          .insert(playerSportLevels)
          .values({
            playerId,
            sportId,
            level,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [playerSportLevels.playerId, playerSportLevels.sportId],
            set: { level, updatedAt: now },
          });
      }

      const levelsMap = await loadSportLevelsByPlayerIds(tx, [playerId]);
      return mapPlayerRow(updated, levelsMap.get(playerId) ?? {});
    });
  },

  /**
   * Soft-archive a player owned by `clubId` so historical match records remain intact.
   * Returns `null` when the player does not exist or belongs to another club.
   */
  async archivePlayer(clubId: string, playerId: string): Promise<Player | null> {
    return this.updatePlayer(clubId, playerId, { archived: true });
  },

  /** Bulk-import players with a skill rating for `sportId` in a single transaction. */
  async bulkImportPlayers(
    clubId: string,
    sportId: SportId,
    rows: BulkImportPlayerRow[],
  ): Promise<Player[]> {
    const sportDef = getSportDefinition(sportId);
    if (rows.length === 0) {
      return [];
    }

    const normalized = rows.map((row, index) => {
      const name = row.name.trim();
      if (!name) {
        throw new QueueValidationError(`Import row #${index + 1} is missing a player name`);
      }
      assertValidGender(row.gender);
      assertValidSkillTier(row.level);
      return {
        name,
        gender: row.gender,
        level: row.level,
        defaultActive: row.defaultActive ?? true,
      };
    });

    const now = new Date();
    return db.transaction(async (tx) => {
      const createdRows = await tx
        .insert(players)
        .values(
          normalized.map((row) => ({
            clubId,
            name: row.name,
            gender: row.gender,
            defaultActive: row.defaultActive,
            archived: false,
            createdAt: now,
            updatedAt: now,
          })),
        )
        .returning();

      await tx.insert(playerSportLevels).values(
        createdRows.map((created, index) => ({
          playerId: created.id,
          sportId: sportDef.id,
          level: normalized[index].level,
          updatedAt: now,
        })),
      );

      return createdRows.map((created, index) =>
        mapPlayerRow(created, { [sportDef.id]: normalized[index].level }),
      );
    });
  },
};

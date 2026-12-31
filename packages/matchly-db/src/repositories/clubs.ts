import { getSportDefinition } from '@matchly/core';
import type { Club, LevelScale, SportId } from '@matchly/types';
import { and, eq } from 'drizzle-orm';
import { db } from '../client';
import { clubs } from '../schema';
import {
  ConflictError,
  QueueValidationError,
  getPgConstraintName,
  getPgErrorCode,
} from './sessions';

/** Input payload for creating a club during onboarding. */
export interface CreateClubInput {
  ownerUserId: string;
  name: string;
  enabledSports: SportId[];
  levelScale?: LevelScale;
  defaultCourtCount?: number;
}

/** Partial update payload for club settings. */
export interface UpdateClubPatch {
  name?: string;
  enabledSports?: SportId[];
  levelScale?: LevelScale;
  defaultCourtCount?: number;
}

function mapClubRow(row: typeof clubs.$inferSelect): Club {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    name: row.name,
    enabledSports: [...row.enabledSports],
    levelScale: row.levelScale,
    defaultCourtCount: row.defaultCourtCount,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

function validateEnabledSports(sports: SportId[]): SportId[] {
  if (!Array.isArray(sports) || sports.length === 0) {
    throw new QueueValidationError('At least one sport must be enabled');
  }
  const unique = [...new Set(sports)];
  for (const sportId of unique) {
    getSportDefinition(sportId);
  }
  return unique;
}

function validateDefaultCourtCount(count: number): number {
  if (!Number.isInteger(count) || count < 1) {
    throw new QueueValidationError('Default court count must be an integer >= 1');
  }
  return count;
}

function rethrowClubWriteError(error: unknown): never {
  if (getPgErrorCode(error) === '23505') {
    if (getPgConstraintName(error) === 'clubs_owner_user_id_unique') {
      throw new ConflictError('Club already exists for this account.', '23505');
    }
    throw new ConflictError('Club name is already taken.', '23505');
  }
  throw error;
}

/** Repository for multi-tenant club profiles owned by QueueMaster accounts. */
export const clubsRepo = {
  /** Return the club owned by `userId`, or `null` if onboarding has not completed. */
  async getClubByOwner(userId: string): Promise<Club | null> {
    const [row] = await db
      .select()
      .from(clubs)
      .where(eq(clubs.ownerUserId, userId));
    return row ? mapClubRow(row) : null;
  },

  /** Create a new club profile, mapping case-insensitive name collisions to `ConflictError`. */
  async createClub(input: CreateClubInput): Promise<Club> {
    const name = input.name.trim();
    if (!name) {
      throw new QueueValidationError('Club name is required');
    }
    const enabledSports = validateEnabledSports(input.enabledSports);
    const defaultCourtCount = validateDefaultCourtCount(
      input.defaultCourtCount ?? 2,
    );
    const levelScale: LevelScale = input.levelScale ?? '7-tier';

    try {
      const [created] = await db
        .insert(clubs)
        .values({
          ownerUserId: input.ownerUserId,
          name,
          enabledSports,
          levelScale,
          defaultCourtCount,
        })
        .returning();
      return mapClubRow(created);
    } catch (error) {
      rethrowClubWriteError(error);
    }
  },

  /** Update a club strictly when owned by `ownerUserId`; returns `null` otherwise. */
  async updateClub(
    clubId: string,
    ownerUserId: string,
    patch: UpdateClubPatch,
  ): Promise<Club | null> {
    const updates: Partial<typeof clubs.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      if (!trimmed) {
        throw new QueueValidationError('Club name cannot be empty');
      }
      updates.name = trimmed;
    }
    if (patch.enabledSports !== undefined) {
      updates.enabledSports = validateEnabledSports(patch.enabledSports);
    }
    if (patch.levelScale !== undefined) {
      updates.levelScale = patch.levelScale;
    }
    if (patch.defaultCourtCount !== undefined) {
      updates.defaultCourtCount = validateDefaultCourtCount(
        patch.defaultCourtCount,
      );
    }

    try {
      const [updated] = await db
        .update(clubs)
        .set(updates)
        .where(and(eq(clubs.id, clubId), eq(clubs.ownerUserId, ownerUserId)))
        .returning();
      return updated ? mapClubRow(updated) : null;
    } catch (error) {
      rethrowClubWriteError(error);
    }
  },
};

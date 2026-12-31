import type { MatchRecord, SkillTier, SportId } from '@matchly/types';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import { db } from '../client';
import { matches } from '../schema';
import { mapMatchRow } from './sessions';

const DEFAULT_MATCH_LIMIT = 100;
const MAX_MATCH_LIMIT = 500;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Optional filters for querying completed club matches. */
export interface MatchHistoryFilters {
  sportId?: SportId;
  sessionId?: string;
  limit?: number;
}

/** Optional filters for computing the club leaderboard via SQL aggregation. */
export interface LeaderboardFilters {
  sportId?: SportId;
  timeframe?: 'all' | '30d';
  sessionId?: string;
}

/** Aggregated club leaderboard row computed from completed `matches`. */
export interface LeaderboardEntry {
  playerId: string;
  playerName: string;
  gamesPlayed: number;
  wins: number;
  losses: number;
  winRate: number;
  currentLevel: SkillTier | null;
}

/** Repository for multi-tenant match history and sport-filterable leaderboards. */
export const historyRepo = {
  /** List completed matches belonging to `clubId`, newest finished first. */
  async listClubMatches(
    clubId: string,
    filters: MatchHistoryFilters = {},
  ): Promise<MatchRecord[]> {
    const conditions: SQL[] = [
      eq(matches.clubId, clubId),
      eq(matches.status, 'completed'),
    ];
    if (filters.sportId) {
      conditions.push(eq(matches.sportId, filters.sportId));
    }
    if (filters.sessionId) {
      conditions.push(eq(matches.sessionId, filters.sessionId));
    }

    const requestedLimit = filters.limit ?? DEFAULT_MATCH_LIMIT;
    const limit = Math.max(1, Math.min(MAX_MATCH_LIMIT, Math.trunc(requestedLimit)));

    const rows = await db
      .select()
      .from(matches)
      .where(and(...conditions))
      .orderBy(desc(matches.finishedAt), desc(matches.startedAt))
      .limit(limit);

    return rows.map(mapMatchRow);
  },

  /** Compute club player rankings (wins, win rate, games played) via PostgreSQL aggregation on `matches`. */
  async getSportLeaderboard(
    clubId: string,
    filters: LeaderboardFilters = {},
  ): Promise<LeaderboardEntry[]> {
    const whereParts: SQL[] = [
      sql`m.club_id = ${clubId}`,
      sql`m.status = 'completed'`,
    ];
    if (filters.sportId) {
      whereParts.push(sql`m.sport_id = ${filters.sportId}`);
    }
    if (filters.sessionId) {
      whereParts.push(sql`m.session_id = ${filters.sessionId}`);
    }
    if (filters.timeframe === '30d') {
      const cutoff = new Date(Date.now() - THIRTY_DAYS_MS);
      whereParts.push(sql`m.finished_at >= ${cutoff}`);
    }

    const whereClause = sql.join(whereParts, sql` AND `);
    const levelJoin = filters.sportId
      ? sql`LEFT JOIN player_sport_levels psl ON psl.player_id = pr.player_id AND psl.sport_id = ${filters.sportId}`
      : sql``;
    const levelSelect = filters.sportId
      ? sql`psl.level::smallint AS "currentLevel"`
      : sql`NULL::smallint AS "currentLevel"`;
    const levelGroup = filters.sportId ? sql`, psl.level` : sql``;

    const result = await db.execute<Record<string, unknown>>(sql`
      WITH participant_results AS (
        SELECT
          (elem->>'id')::uuid AS player_id,
          elem->>'name' AS snapshot_name,
          CASE WHEN m.winner = 'A' THEN 1 ELSE 0 END AS is_win,
          CASE WHEN m.winner = 'B' THEN 1 ELSE 0 END AS is_loss
        FROM matches m
        CROSS JOIN LATERAL jsonb_array_elements(m.team_a) AS elem
        WHERE ${whereClause}
        UNION ALL
        SELECT
          (elem->>'id')::uuid AS player_id,
          elem->>'name' AS snapshot_name,
          CASE WHEN m.winner = 'B' THEN 1 ELSE 0 END AS is_win,
          CASE WHEN m.winner = 'A' THEN 1 ELSE 0 END AS is_loss
        FROM matches m
        CROSS JOIN LATERAL jsonb_array_elements(m.team_b) AS elem
        WHERE ${whereClause}
      )
      SELECT
        pr.player_id::text AS "playerId",
        COALESCE(p.name, MAX(pr.snapshot_name)) AS "playerName",
        COUNT(*)::int AS "gamesPlayed",
        SUM(pr.is_win)::int AS "wins",
        SUM(pr.is_loss)::int AS "losses",
        CASE
          WHEN SUM(pr.is_win + pr.is_loss) > 0
          THEN ROUND((SUM(pr.is_win)::numeric / SUM(pr.is_win + pr.is_loss)::numeric) * 100, 1)::float8
          ELSE 0::float8
        END AS "winRate",
        ${levelSelect}
      FROM participant_results pr
      LEFT JOIN players p ON p.id = pr.player_id AND p.club_id = ${clubId}
      ${levelJoin}
      GROUP BY pr.player_id, p.name${levelGroup}
      ORDER BY "wins" DESC, "winRate" DESC, "gamesPlayed" DESC, "playerName" ASC
    `);

    const rows = Array.isArray(result) ? result : [];
    return rows.map((row) => ({
      playerId: String(row.playerId),
      playerName: String(row.playerName),
      gamesPlayed: Number(row.gamesPlayed),
      wins: Number(row.wins),
      losses: Number(row.losses),
      winRate: Number(row.winRate),
      currentLevel:
        row.currentLevel === null || row.currentLevel === undefined
          ? null
          : (Number(row.currentLevel) as SkillTier),
    }));
  },
};

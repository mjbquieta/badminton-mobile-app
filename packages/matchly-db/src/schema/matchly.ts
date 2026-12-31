import type {
  DeferPriority,
  Gender,
  LevelScale,
  MatchFormat,
  MatchPlayerSnapshot,
  MatchStatus,
  QueueItemKind,
  QueueItemStatus,
  QueueMode,
  SessionPlayerAvailability,
  SessionStatus,
  SkillTier,
  SportId,
} from '@matchly/types';
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { authUsers } from './auth';

export const clubs = pgTable(
  'clubs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: text('owner_user_id')
      .notNull()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    enabledSports: text('enabled_sports')
      .array()
      .$type<SportId[]>()
      .notNull()
      .default(sql`ARRAY['badminton']::text[]`),
    levelScale: text('level_scale').$type<LevelScale>().notNull().default('7-tier'),
    defaultCourtCount: integer('default_court_count').notNull().default(2),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('clubs_name_lower_unique').on(sql`lower(${table.name})`),
    uniqueIndex('clubs_owner_user_id_unique').on(table.ownerUserId),
    check('clubs_level_scale_check', sql`${table.levelScale} IN ('7-tier', '4-tier')`),
    check('clubs_default_court_count_check', sql`${table.defaultCourtCount} >= 1`),
  ],
);

export const players = pgTable(
  'players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    gender: text('gender').$type<Gender>().notNull(),
    defaultActive: boolean('default_active').notNull().default(true),
    archived: boolean('archived').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('players_club_id_idx').on(table.clubId),
    check('players_gender_check', sql`${table.gender} IN ('MALE', 'FEMALE')`),
  ],
);

export const playerSportLevels = pgTable(
  'player_sport_levels',
  {
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    sportId: text('sport_id').$type<SportId>().notNull(),
    level: smallint('level').$type<SkillTier>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.playerId, table.sportId] }),
    check('player_sport_levels_level_check', sql`${table.level} BETWEEN 1 AND 7`),
  ],
);

export const queueSessions = pgTable(
  'queue_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubs.id, { onDelete: 'cascade' }),
    sportId: text('sport_id').$type<SportId>().notNull(),
    name: text('name').notNull(),
    queueMode: text('queue_mode').$type<QueueMode>().notNull(),
    status: text('status').$type<SessionStatus>().notNull().default('active'),
    shareCode: text('share_code').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('queue_sessions_share_code_unique').on(table.shareCode),
    index('queue_sessions_club_id_idx').on(table.clubId),
    check('queue_sessions_queue_mode_check', sql`${table.queueMode} IN ('skill-band', 'paddle-stack')`),
    check('queue_sessions_status_check', sql`${table.status} IN ('active', 'completed')`),
  ],
);

export const sessionPlayers = pgTable(
  'session_players',
  {
    sessionId: uuid('session_id')
      .notNull()
      .references(() => queueSessions.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'cascade' }),
    status: text('status').$type<SessionPlayerAvailability>().notNull().default('active'),
    gamesPlayed: integer('games_played').notNull().default(0),
    queueGamesOffset: integer('queue_games_offset').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    waitSince: timestamp('wait_since', { withTimezone: true }).notNull().defaultNow(),
    deferPriority: text('defer_priority').$type<DeferPriority>(),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.playerId] }),
    check('session_players_status_check', sql`${table.status} IN ('active', 'away')`),
    check(
      'session_players_defer_priority_check',
      sql`${table.deferPriority} IS NULL OR ${table.deferPriority} = 'next'`,
    ),
    check('session_players_games_played_check', sql`${table.gamesPlayed} >= 0`),
    check('session_players_queue_games_offset_check', sql`${table.queueGamesOffset} >= 0`),
    check('session_players_wins_check', sql`${table.wins} >= 0`),
  ],
);

export const sessionCourts = pgTable(
  'session_courts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => queueSessions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    format: text('format').$type<MatchFormat>().notNull().default('doubles'),
    skillBandMin: smallint('skill_band_min').$type<SkillTier>(),
    skillBandMax: smallint('skill_band_max').$type<SkillTier>(),
    activeMatchId: uuid('active_match_id').references((): AnyPgColumn => matches.id, {
      onDelete: 'set null',
    }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [
    index('session_courts_session_id_idx').on(table.sessionId),
    check('session_courts_format_check', sql`${table.format} IN ('doubles', 'singles')`),
    check(
      'session_courts_skill_band_check',
      sql`(${table.skillBandMin} IS NULL OR ${table.skillBandMin} BETWEEN 1 AND 7) AND (${table.skillBandMax} IS NULL OR ${table.skillBandMax} BETWEEN 1 AND 7) AND (${table.skillBandMin} IS NULL OR ${table.skillBandMax} IS NULL OR ${table.skillBandMin} <= ${table.skillBandMax})`,
    ),
  ],
);

export const queueItems = pgTable(
  'queue_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => queueSessions.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: text('kind').$type<QueueItemKind>().notNull(),
    format: text('format').$type<MatchFormat>().notNull().default('doubles'),
    skillBandLabel: text('skill_band_label').notNull(),
    skillBandMin: smallint('skill_band_min').$type<SkillTier>().notNull(),
    skillBandMax: smallint('skill_band_max').$type<SkillTier>().notNull(),
    teamAPlayerIds: uuid('team_a_player_ids')
      .array()
      .notNull()
      .default(sql`ARRAY[]::uuid[]`),
    teamBPlayerIds: uuid('team_b_player_ids')
      .array()
      .notNull()
      .default(sql`ARRAY[]::uuid[]`),
    status: text('status').$type<QueueItemStatus>().notNull().default('queued'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('queue_items_session_status_pos_idx').on(table.sessionId, table.status, table.position),
    check('queue_items_kind_check', sql`${table.kind} IN ('match', 'stack')`),
    check('queue_items_format_check', sql`${table.format} IN ('doubles', 'singles')`),
    check('queue_items_status_check', sql`${table.status} IN ('queued', 'promoted', 'cancelled')`),
    check(
      'queue_items_skill_band_check',
      sql`${table.skillBandMin} BETWEEN 1 AND 7 AND ${table.skillBandMax} BETWEEN 1 AND 7 AND ${table.skillBandMin} <= ${table.skillBandMax}`,
    ),
  ],
);

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => queueSessions.id, { onDelete: 'cascade' }),
    clubId: uuid('club_id')
      .notNull()
      .references(() => clubs.id, { onDelete: 'cascade' }),
    sportId: text('sport_id').$type<SportId>().notNull(),
    courtId: uuid('court_id').references((): AnyPgColumn => sessionCourts.id, {
      onDelete: 'set null',
    }),
    courtNameSnapshot: text('court_name_snapshot').notNull(),
    format: text('format').$type<MatchFormat>().notNull(),
    teamA: jsonb('team_a').$type<MatchPlayerSnapshot[]>().notNull(),
    teamB: jsonb('team_b').$type<MatchPlayerSnapshot[]>().notNull(),
    scoreA: smallint('score_a'),
    scoreB: smallint('score_b'),
    winner: text('winner').$type<'A' | 'B'>(),
    status: text('status').$type<MatchStatus>().notNull().default('in_progress'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    index('matches_session_id_idx').on(table.sessionId),
    index('matches_club_sport_idx').on(table.clubId, table.sportId),
    check('matches_format_check', sql`${table.format} IN ('doubles', 'singles')`),
    check('matches_winner_check', sql`${table.winner} IS NULL OR ${table.winner} IN ('A', 'B')`),
    check('matches_status_check', sql`${table.status} IN ('in_progress', 'completed', 'cancelled')`),
    check('matches_score_a_check', sql`${table.scoreA} IS NULL OR ${table.scoreA} >= 0`),
    check('matches_score_b_check', sql`${table.scoreB} IS NULL OR ${table.scoreB} >= 0`),
  ],
);

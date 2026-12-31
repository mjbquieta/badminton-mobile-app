import fs from 'node:fs';
import path from 'node:path';
import { getTableColumns, getTableName } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from '../src/schema';

const repoRoot = path.resolve(__dirname, '../../..');

describe('@matchly/db schema contract', () => {
  it('exports all 12 expected tables with exact PostgreSQL table names', () => {
    expect(getTableName(schema.authUsers)).toBe('auth_users');
    expect(getTableName(schema.authSessions)).toBe('auth_sessions');
    expect(getTableName(schema.authAccounts)).toBe('auth_accounts');
    expect(getTableName(schema.authVerifications)).toBe('auth_verifications');
    expect(getTableName(schema.clubs)).toBe('clubs');
    expect(getTableName(schema.players)).toBe('players');
    expect(getTableName(schema.playerSportLevels)).toBe('player_sport_levels');
    expect(getTableName(schema.queueSessions)).toBe('queue_sessions');
    expect(getTableName(schema.sessionPlayers)).toBe('session_players');
    expect(getTableName(schema.sessionCourts)).toBe('session_courts');
    expect(getTableName(schema.queueItems)).toBe('queue_items');
    expect(getTableName(schema.matches)).toBe('matches');
  });

  it('defines Better Auth required columns on auth_users, auth_sessions, auth_accounts, and auth_verifications', () => {
    expect(Object.keys(getTableColumns(schema.authUsers)).sort()).toEqual([
      'createdAt',
      'email',
      'emailVerified',
      'id',
      'image',
      'name',
      'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.authSessions)).sort()).toEqual([
      'createdAt',
      'expiresAt',
      'id',
      'ipAddress',
      'token',
      'updatedAt',
      'userAgent',
      'userId',
    ]);
    expect(Object.keys(getTableColumns(schema.authAccounts)).sort()).toEqual([
      'accessToken',
      'accessTokenExpiresAt',
      'accountId',
      'createdAt',
      'id',
      'idToken',
      'password',
      'providerId',
      'refreshToken',
      'refreshTokenExpiresAt',
      'scope',
      'updatedAt',
      'userId',
    ]);
    expect(Object.keys(getTableColumns(schema.authVerifications)).sort()).toEqual([
      'createdAt',
      'expiresAt',
      'id',
      'identifier',
      'updatedAt',
      'value',
    ]);
  });

  it('defines exact Section 6.2 columns on domain tables', () => {
    expect(Object.keys(getTableColumns(schema.clubs)).sort()).toEqual([
      'createdAt',
      'defaultCourtCount',
      'enabledSports',
      'id',
      'levelScale',
      'name',
      'ownerUserId',
      'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.players)).sort()).toEqual([
      'archived',
      'clubId',
      'createdAt',
      'defaultActive',
      'gender',
      'id',
      'name',
      'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.playerSportLevels)).sort()).toEqual([
      'level',
      'playerId',
      'sportId',
      'updatedAt',
    ]);
    expect(Object.keys(getTableColumns(schema.queueSessions)).sort()).toEqual([
      'clubId',
      'createdAt',
      'endedAt',
      'id',
      'name',
      'queueMode',
      'shareCode',
      'sportId',
      'startedAt',
      'status',
    ]);
    expect(Object.keys(getTableColumns(schema.sessionPlayers)).sort()).toEqual([
      'deferPriority',
      'gamesPlayed',
      'playerId',
      'queueGamesOffset',
      'sessionId',
      'status',
      'waitSince',
      'wins',
    ]);
    expect(Object.keys(getTableColumns(schema.sessionCourts)).sort()).toEqual([
      'activeMatchId',
      'format',
      'id',
      'name',
      'sessionId',
      'skillBandMax',
      'skillBandMin',
      'sortOrder',
    ]);
    expect(Object.keys(getTableColumns(schema.queueItems)).sort()).toEqual([
      'createdAt',
      'format',
      'id',
      'kind',
      'position',
      'sessionId',
      'skillBandLabel',
      'skillBandMax',
      'skillBandMin',
      'status',
      'teamAPlayerIds',
      'teamBPlayerIds',
    ]);
    expect(Object.keys(getTableColumns(schema.matches)).sort()).toEqual([
      'clubId',
      'courtId',
      'courtNameSnapshot',
      'finishedAt',
      'format',
      'id',
      'scoreA',
      'scoreB',
      'sessionId',
      'sportId',
      'startedAt',
      'status',
      'teamA',
      'teamB',
      'winner',
    ]);
  });

  it('defines key unique indexes, composite PKs, and text ownerUserId FK to auth_users', () => {
    const clubsConfig = getTableConfig(schema.clubs);
    const clubsCols = getTableColumns(schema.clubs);
    expect(clubsCols.ownerUserId.dataType).toBe('string');
    expect(clubsCols.ownerUserId.columnType).toBe('PgText');
    expect(clubsConfig.indexes.some((idx) => idx.config.unique && idx.config.name === 'clubs_name_lower_unique')).toBe(
      true,
    );
    expect(
      clubsConfig.indexes.some((idx) => idx.config.unique && idx.config.name === 'clubs_owner_user_id_unique'),
    ).toBe(true);
    expect(clubsConfig.indexes.some((idx) => idx.config.name === 'clubs_owner_user_id_idx')).toBe(false);
    expect(clubsConfig.foreignKeys.some((fk) => getTableName(fk.reference().foreignTable) === 'auth_users')).toBe(true);

    const sessionsConfig = getTableConfig(schema.queueSessions);
    expect(
      sessionsConfig.indexes.some(
        (idx) => idx.config.unique && idx.config.name === 'queue_sessions_share_code_unique',
      ),
    ).toBe(true);

    const pslConfig = getTableConfig(schema.playerSportLevels);
    expect(pslConfig.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['player_id', 'sport_id']);

    const spConfig = getTableConfig(schema.sessionPlayers);
    expect(spConfig.primaryKeys[0]?.columns.map((c) => c.name)).toEqual(['session_id', 'player_id']);

    const courtsConfig = getTableConfig(schema.sessionCourts);
    expect(courtsConfig.foreignKeys.some((fk) => getTableName(fk.reference().foreignTable) === 'matches')).toBe(true);
  });

  it('hardens docker-compose.yml against public Postgres exposure and enforces scram-sha-256', () => {
    const prodCompose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    expect(prodCompose).toContain('postgres:16-alpine');
    expect(prodCompose).toContain('scram-sha-256');
    expect(prodCompose).toContain('matchly_internal');
    expect(prodCompose).toContain('internal: true');
    expect(prodCompose).toContain('pg_isready');
    expect(prodCompose).toContain('$$POSTGRES_USER');
    expect(prodCompose).toContain('$$POSTGRES_DB');
    expect(prodCompose).not.toMatch(/(?<!\$)\$POSTGRES_USER/);
    expect(prodCompose).not.toMatch(/(?<!\$)\$POSTGRES_DB/);
    expect(prodCompose).toContain('matchly_pgdata');
    expect(prodCompose).not.toMatch(/5432/);

    const devCompose = fs.readFileSync(path.join(repoRoot, 'docker-compose.dev.yml'), 'utf8');
    expect(devCompose).toContain('127.0.0.1:5432:5432');
    expect(devCompose).toContain('scram-sha-256');
    expect(devCompose).toContain('$$POSTGRES_USER');
    expect(devCompose).toContain('$$POSTGRES_DB');
    expect(devCompose).not.toMatch(/(?<!\$)\$POSTGRES_USER/);
    expect(devCompose).not.toMatch(/(?<!\$)\$POSTGRES_DB/);
    expect(devCompose).not.toMatch(/0\.0\.0\.0:5432/);

    const caddyfile = fs.readFileSync(path.join(repoRoot, 'Caddyfile'), 'utf8');
    expect(caddyfile).toContain('{$MATCHLY_DOMAIN}');
    expect(caddyfile).toContain('@compressible not path /api/live/*/stream');
    expect(caddyfile).toContain('encode @compressible gzip zstd');
    expect(caddyfile).not.toMatch(/^\s*encode\s+gzip/m);
    expect(caddyfile).toContain('reverse_proxy web:3000');
    expect(caddyfile).toContain('flush_interval -1');

    const backupScript = fs.readFileSync(path.join(repoRoot, 'scripts/backup-postgres.sh'), 'utf8');
    expect(backupScript).toContain('umask 077');
    expect(backupScript).toContain(
      `sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges'`,
    );

    const envExample = fs.readFileSync(path.join(repoRoot, '.env.example'), 'utf8');
    const activeEnv = Object.fromEntries(
      envExample
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#') && line.includes('='))
        .map((line) => {
          const idx = line.indexOf('=');
          return [line.slice(0, idx), line.slice(idx + 1)];
        }),
    );
    const dbUrl = new URL(activeEnv.DATABASE_URL);
    expect(decodeURIComponent(dbUrl.username)).toBe(activeEnv.POSTGRES_USER);
    expect(decodeURIComponent(dbUrl.password)).toBe(activeEnv.POSTGRES_PASSWORD);
    expect(dbUrl.pathname.replace(/^\//, '')).toBe(activeEnv.POSTGRES_DB);
  });
});

import type { SessionBoardState } from '@matchly/types';
import { describe, expect, it } from 'vitest';
import { buildLiveDisplayProjection } from '../src/repositories/sessions';

const sampleBoardFixture: SessionBoardState = {
  session: {
    id: 'session-1',
    clubId: 'club-secret-999',
    sportId: 'badminton',
    name: 'Tuesday Badminton',
    queueMode: 'skill-band',
    status: 'active',
    shareCode: 'K7P2MX',
    startedAt: 1_700_000_000_000,
    endedAt: null,
    createdAt: 1_699_999_900_000,
  },
  clubName: 'Shuttle Club',
  levelScale: '7-tier',
  courts: [
    {
      id: 'court-2',
      sessionId: 'session-1',
      name: 'Court 2',
      format: 'doubles',
      skillBandMin: 3,
      skillBandMax: 4,
      activeMatchId: null,
      sortOrder: 1,
    },
    {
      id: 'court-1',
      sessionId: 'session-1',
      name: 'Court 1',
      format: 'doubles',
      skillBandMin: null,
      skillBandMax: null,
      activeMatchId: 'match-active-1',
      sortOrder: 0,
    },
  ],
  activeMatches: [
    {
      id: 'match-active-1',
      sessionId: 'session-1',
      clubId: 'club-secret-999',
      sportId: 'badminton',
      courtId: 'court-1',
      courtNameSnapshot: 'Court 1',
      format: 'doubles',
      teamA: [
        Object.assign({ id: 'p-1', name: 'Alice', level: 4 as const }, {
          gender: 'FEMALE',
          email: 'alice@club.example',
        }),
        { id: 'p-2', name: 'Bob', level: 4 },
      ],
      teamB: [
        { id: 'p-3', name: 'Cara', level: 3 },
        { id: 'p-4', name: 'Dan', level: 5 },
      ],
      scoreA: null,
      scoreB: null,
      winner: null,
      status: 'in_progress',
      startedAt: 1_700_000_100_000,
      finishedAt: null,
    },
  ],
  queueItems: [
    {
      id: 'q-cancelled',
      sessionId: 'session-1',
      position: 0,
      kind: 'match',
      format: 'doubles',
      skillBandLabel: 'Mix',
      skillBandMin: 1,
      skillBandMax: 7,
      teamAPlayerIds: ['p-9'],
      teamBPlayerIds: [],
      status: 'cancelled',
      createdAt: 1_700_000_120_000,
    },
    {
      id: 'q-2',
      sessionId: 'session-1',
      position: 1,
      kind: 'stack',
      format: 'doubles',
      skillBandLabel: 'Int – H.Int',
      skillBandMin: 3,
      skillBandMax: 4,
      teamAPlayerIds: ['p-10'],
      teamBPlayerIds: [],
      status: 'queued',
      createdAt: 1_700_000_150_000,
    },
    {
      id: 'q-1',
      sessionId: 'session-1',
      position: 0,
      kind: 'match',
      format: 'doubles',
      skillBandLabel: 'Mix',
      skillBandMin: 1,
      skillBandMax: 7,
      teamAPlayerIds: ['p-5', 'p-6'],
      teamBPlayerIds: ['p-7', 'p-8'],
      status: 'queued',
      createdAt: 1_700_000_130_000,
    },
  ],
  sessionPlayers: [
    {
      sessionId: 'session-1',
      playerId: 'p-1',
      status: 'active',
      gamesPlayed: 1,
      queueGamesOffset: 0,
      wins: 1,
      waitSince: 1_700_000_010_000,
      deferPriority: null,
    },
    {
      sessionId: 'session-1',
      playerId: 'p-5',
      status: 'active',
      gamesPlayed: 1,
      queueGamesOffset: 0,
      wins: 0,
      waitSince: 1_700_000_020_000,
      deferPriority: null,
    },
    {
      sessionId: 'session-1',
      playerId: 'p-9',
      status: 'active',
      gamesPlayed: 2,
      queueGamesOffset: 0,
      wins: 2,
      waitSince: 1_700_000_030_000,
      deferPriority: null,
    },
    {
      sessionId: 'session-1',
      playerId: 'p-10',
      status: 'active',
      gamesPlayed: 0,
      queueGamesOffset: 0,
      wins: 0,
      waitSince: 1_700_000_040_000,
      deferPriority: null,
    },
    {
      sessionId: 'session-1',
      playerId: 'p-11',
      status: 'away',
      gamesPlayed: 0,
      queueGamesOffset: 0,
      wins: 0,
      waitSince: 1_700_000_005_000,
      deferPriority: null,
    },
    {
      sessionId: 'session-1',
      playerId: 'p-12',
      status: 'active',
      gamesPlayed: 3,
      queueGamesOffset: 0,
      wins: 1,
      waitSince: 1_700_000_050_000,
      deferPriority: 'next',
    },
    {
      sessionId: 'session-1',
      playerId: 'p-13',
      status: 'active',
      gamesPlayed: 1,
      queueGamesOffset: 2,
      wins: 0,
      waitSince: 1_700_000_001_000,
      deferPriority: null,
    },
  ],
  players: [
    Object.assign(
      {
        id: 'p-1',
        clubId: 'club-secret-999',
        name: 'Alice',
        gender: 'FEMALE' as const,
        defaultActive: true,
        archived: false,
        sportLevels: { badminton: 4 as const },
      },
      { email: 'alice@club.example', ownerUserId: 'user-secret-1' },
    ),
    {
      id: 'p-2',
      clubId: 'club-secret-999',
      name: 'Bob',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 4 },
    },
    {
      id: 'p-3',
      clubId: 'club-secret-999',
      name: 'Cara',
      gender: 'FEMALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 3 },
    },
    {
      id: 'p-4',
      clubId: 'club-secret-999',
      name: 'Dan',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 5 },
    },
    {
      id: 'p-5',
      clubId: 'club-secret-999',
      name: 'Eli',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 3 },
    },
    {
      id: 'p-6',
      clubId: 'club-secret-999',
      name: 'Fay',
      gender: 'FEMALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 3 },
    },
    {
      id: 'p-7',
      clubId: 'club-secret-999',
      name: 'Gus',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 4 },
    },
    {
      id: 'p-8',
      clubId: 'club-secret-999',
      name: 'Hana',
      gender: 'FEMALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 4 },
    },
    {
      id: 'p-9',
      clubId: 'club-secret-999',
      name: 'IanWait',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 2 },
    },
    {
      id: 'p-10',
      clubId: 'club-secret-999',
      name: 'JoyQueued',
      gender: 'FEMALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 3 },
    },
    {
      id: 'p-11',
      clubId: 'club-secret-999',
      name: 'JudeAway',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 5 },
    },
    {
      id: 'p-12',
      clubId: 'club-secret-999',
      name: 'LaurieNext',
      gender: 'FEMALE',
      defaultActive: true,
      archived: false,
      sportLevels: { badminton: 4 },
    },
    {
      id: 'p-13',
      clubId: 'club-secret-999',
      name: 'UnratedLate',
      gender: 'MALE',
      defaultActive: true,
      archived: false,
      sportLevels: { pickleball: 4 },
    },
  ],
  recentMatches: [],
};

describe('buildLiveDisplayProjection', () => {
  it('strips gender, emails, clubId, ownerUserId, and away players from public payload', () => {
    const projection = buildLiveDisplayProjection(sampleBoardFixture, 1_700_000_200_000);
    const serialized = JSON.stringify(projection);

    expect(serialized).not.toContain('gender');
    expect(serialized).not.toContain('MALE');
    expect(serialized).not.toContain('FEMALE');
    expect(serialized).not.toContain('@');
    expect(serialized).not.toContain('ownerUserId');
    expect(serialized).not.toContain('clubId');
    expect(serialized).not.toContain('club-secret-999');
    expect(serialized).not.toContain('user-secret-1');
    expect(serialized).not.toContain('queueGamesOffset');
    expect(serialized).not.toContain('archived');
    expect(serialized).not.toContain('defaultActive');
    expect(projection.waitingOrder.every((p) => p.name !== 'JudeAway')).toBe(true);
    expect(projection.updatedAt).toBe(1_700_000_200_000);
  });

  it('orders courts by sortOrder and strips non-public fields from activeMatch snapshots', () => {
    const projection = buildLiveDisplayProjection(sampleBoardFixture, 1_700_000_200_000);

    expect(projection.courts.map((c) => c.name)).toEqual(['Court 1', 'Court 2']);
    expect(projection.courts[0]?.activeMatch?.teamA[0]).toEqual({
      id: 'p-1',
      name: 'Alice',
      level: 4,
    });
    expect(projection.courts[1]?.activeMatch).toBeNull();
  });

  it('includes only queued items in upNext ordered by position with accurate readiness', () => {
    const projection = buildLiveDisplayProjection(sampleBoardFixture, 1_700_000_200_000);

    expect(projection.upNext.map((q) => q.id)).toEqual(['q-1', 'q-2']);
    expect(projection.upNext[0]?.isReady).toBe(true);
    expect(projection.upNext[1]?.isReady).toBe(false);
    expect(projection.upNext[0]?.teamA).toEqual([
      { id: 'p-5', name: 'Eli', level: 3 },
      { id: 'p-6', name: 'Fay', level: 3 },
    ]);
  });

  it('excludes on-court and queued players from waitingOrder and applies fairness ordering', () => {
    const projection = buildLiveDisplayProjection(sampleBoardFixture, 1_700_000_200_000);

    expect(projection.waitingOrder.map((p) => p.name)).toEqual([
      'LaurieNext',
      'IanWait',
      'UnratedLate',
    ]);
    expect(projection.waitingOrder[0]).toEqual({
      id: 'p-12',
      name: 'LaurieNext',
      level: 4,
      gamesPlayed: 3,
      waitSince: 1_700_000_050_000,
      deferPriority: 'next',
    });
    expect(projection.waitingOrder[2]?.level).toBeNull();
  });

  it('preserves completed status and endedAt for ended session banners', () => {
    const endedBoard: SessionBoardState = {
      ...sampleBoardFixture,
      session: {
        ...sampleBoardFixture.session,
        status: 'completed',
        endedAt: 1_700_003_600_000,
      },
    };
    const projection = buildLiveDisplayProjection(endedBoard, 1_700_003_600_500);
    expect(projection.status).toBe('completed');
    expect(projection.endedAt).toBe(1_700_003_600_000);
  });

  it('preserves null levels for unrated players in upNext and activeMatch and forwards levelScale', () => {
    const unratedBoard: SessionBoardState = {
      ...sampleBoardFixture,
      levelScale: '4-tier',
      activeMatches: [
        {
          ...sampleBoardFixture.activeMatches[0]!,
          teamA: [
            { id: 'p-1', name: 'Alice', level: 4 },
            { id: 'p-13', name: 'UnratedLate', level: null },
          ],
        },
      ],
      queueItems: [
        {
          id: 'q-unrated',
          sessionId: 'session-1',
          position: 0,
          kind: 'stack',
          format: 'doubles',
          skillBandLabel: 'Mix',
          skillBandMin: 1,
          skillBandMax: 7,
          teamAPlayerIds: ['p-13', 'p-5'],
          teamBPlayerIds: [],
          status: 'queued',
          createdAt: 1_700_000_130_000,
        },
      ],
    };

    const projection = buildLiveDisplayProjection(unratedBoard, 1_700_000_200_000);
    expect(projection.levelScale).toBe('4-tier');
    expect(projection.courts[0]?.activeMatch?.teamA[1]).toEqual({
      id: 'p-13',
      name: 'UnratedLate',
      level: null,
    });
    expect(projection.upNext[0]?.teamA[0]).toEqual({
      id: 'p-13',
      name: 'UnratedLate',
      level: null,
    });
  });
});

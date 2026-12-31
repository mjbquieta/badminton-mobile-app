import type { Club, MatchRecord, Player } from '@matchly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireClubContext = vi.fn();
const mockListClubPlayers = vi.fn();
const mockCreatePlayer = vi.fn();
const mockUpdatePlayer = vi.fn();
const mockArchivePlayer = vi.fn();
const mockBulkImportPlayers = vi.fn();
const mockListClubMatches = vi.fn();
const mockGetSportLeaderboard = vi.fn();

class MockUnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

class MockClubOnboardingRequiredError extends Error {
  readonly status = 409;
  constructor(message = 'Club onboarding is required') {
    super(message);
    this.name = 'ClubOnboardingRequiredError';
  }
}

class MockQueueValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'QueueValidationError';
  }
}

class MockNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

class MockConflictError extends Error {
  readonly statusCode = 409;
  readonly code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'ConflictError';
    this.code = code;
  }
}

vi.mock('@/lib/session-guard', () => ({
  requireClubContext: mockRequireClubContext,
  UnauthorizedError: MockUnauthorizedError,
  ClubOnboardingRequiredError: MockClubOnboardingRequiredError,
}));

vi.mock('@matchly/db', () => ({
  playersRepo: {
    listClubPlayers: mockListClubPlayers,
    createPlayer: mockCreatePlayer,
    updatePlayer: mockUpdatePlayer,
    archivePlayer: mockArchivePlayer,
    bulkImportPlayers: mockBulkImportPlayers,
  },
  historyRepo: {
    listClubMatches: mockListClubMatches,
    getSportLeaderboard: mockGetSportLeaderboard,
  },
  QueueValidationError: MockQueueValidationError,
  NotFoundError: MockNotFoundError,
  ConflictError: MockConflictError,
}));

const CLUB_A: Club = {
  id: 'club-a',
  ownerUserId: 'user-a',
  name: 'Club Alpha',
  enabledSports: ['badminton', 'pickleball'],
  levelScale: '7-tier',
  defaultCourtCount: 4,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const PLAYER_A: Player = {
  id: 'player-a-1',
  clubId: 'club-a',
  name: 'Alex Rivera',
  gender: 'MALE',
  defaultActive: true,
  archived: false,
  sportLevels: { badminton: 4, pickleball: 3 },
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const MATCH_A: MatchRecord = {
  id: 'match-a-1',
  sessionId: 'session-a-1',
  clubId: 'club-a',
  sportId: 'badminton',
  courtId: 'court-1',
  courtNameSnapshot: 'Court 1',
  format: 'doubles',
  teamA: [
    { id: 'p1', name: 'Alex', level: 4 },
    { id: 'p2', name: 'Sam', level: 4 },
  ],
  teamB: [
    { id: 'p3', name: 'Pat', level: 3 },
    { id: 'p4', name: 'Lee', level: 5 },
  ],
  scoreA: 21,
  scoreB: 17,
  winner: 'A',
  status: 'completed',
  startedAt: 1700000000000,
  finishedAt: 1700000900000,
};

function makeJsonRequest(url: string, method: string, body: unknown): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Cross-club tenant isolation & player/history API handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireClubContext.mockResolvedValue({
      userId: 'user-a',
      club: CLUB_A,
    });
  });

  describe('GET /api/players', () => {
    it('returns 401 when unauthenticated', async () => {
      mockRequireClubContext.mockRejectedValue(new MockUnauthorizedError());
      const { GET } = await import('@/app/api/players/route');

      const response = await GET(new Request('http://localhost:3000/api/players'));
      expect(response.status).toBe(401);
      expect(mockListClubPlayers).not.toHaveBeenCalled();
    });

    it('returns 409 when club onboarding is incomplete', async () => {
      mockRequireClubContext.mockRejectedValue(new MockClubOnboardingRequiredError());
      const { GET } = await import('@/app/api/players/route');

      const response = await GET(new Request('http://localhost:3000/api/players'));
      expect(response.status).toBe(409);
      expect(mockListClubPlayers).not.toHaveBeenCalled();
    });

    it('scopes roster listing strictly to club.id from session and respects includeArchived', async () => {
      mockListClubPlayers.mockResolvedValue([PLAYER_A]);
      const { GET } = await import('@/app/api/players/route');

      const response = await GET(
        new Request('http://localhost:3000/api/players?clubId=club-evil&includeArchived=true'),
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ players: [PLAYER_A] });
      expect(mockListClubPlayers).toHaveBeenCalledWith('club-a', {
        includeArchived: true,
      });
    });
  });

  describe('POST /api/players', () => {
    it('requires gender to be MALE or FEMALE', async () => {
      const { POST } = await import('@/app/api/players/route');

      for (const badPayload of [
        { name: 'Jordan Lee', sportLevels: { badminton: 4 } },
        { name: 'Jordan Lee', gender: 'OTHER', sportLevels: { badminton: 4 } },
        { name: 'Jordan Lee', gender: '', sportLevels: { badminton: 4 } },
      ]) {
        const response = await POST(
          makeJsonRequest('http://localhost:3000/api/players', 'POST', badPayload),
        );
        expect(response.status).toBe(400);
      }
      expect(mockCreatePlayer).not.toHaveBeenCalled();
    });

    it('validates per-sport levels are integers between 1 and 7 and sport is registered', async () => {
      const { POST } = await import('@/app/api/players/route');

      for (const badLevels of [
        { badminton: 0 },
        { badminton: 8 },
        { badminton: 3.5 },
        { pickleball: -1 },
        { tennis: 4 },
      ]) {
        const response = await POST(
          makeJsonRequest('http://localhost:3000/api/players', 'POST', {
            name: 'Jordan Lee',
            gender: 'FEMALE',
            sportLevels: badLevels,
          }),
        );
        expect(response.status).toBe(400);
      }
      expect(mockCreatePlayer).not.toHaveBeenCalled();
    });

    it('rejects blank player names with 400', async () => {
      const { POST } = await import('@/app/api/players/route');

      const response = await POST(
        makeJsonRequest('http://localhost:3000/api/players', 'POST', {
          name: '   ',
          gender: 'MALE',
          sportLevels: { badminton: 3 },
        }),
      );
      expect(response.status).toBe(400);
      expect(mockCreatePlayer).not.toHaveBeenCalled();
    });

    it('ignores client-supplied clubId and creates player under authenticated club.id', async () => {
      mockCreatePlayer.mockResolvedValue(PLAYER_A);
      const { POST } = await import('@/app/api/players/route');

      const response = await POST(
        makeJsonRequest('http://localhost:3000/api/players', 'POST', {
          clubId: 'club-b-spoofed',
          name: '  Alex Rivera  ',
          gender: 'MALE',
          defaultActive: true,
          sportLevels: { badminton: 4, pickleball: 3 },
        }),
      );

      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual({ player: PLAYER_A });
      expect(mockCreatePlayer).toHaveBeenCalledWith('club-a', {
        name: 'Alex Rivera',
        gender: 'MALE',
        defaultActive: true,
        sportLevels: { badminton: 4, pickleball: 3 },
      });
    });
  });

  describe('PATCH /api/players/[id]', () => {
    it('passes club.id from requireClubContext() and returns 404 when player belongs to another club', async () => {
      mockUpdatePlayer.mockResolvedValue(null);
      const { PATCH } = await import('@/app/api/players/[id]/route');

      const response = await PATCH(
        makeJsonRequest('http://localhost:3000/api/players/player-from-club-b', 'PATCH', {
          clubId: 'club-b',
          name: 'Hijacked Name',
          sportLevels: { badminton: 7 },
        }),
        { params: Promise.resolve({ id: 'player-from-club-b' }) },
      );

      expect(response.status).toBe(404);
      expect(mockUpdatePlayer).toHaveBeenCalledWith('club-a', 'player-from-club-b', {
        name: 'Hijacked Name',
        sportLevels: { badminton: 7 },
      });
    });

    it('returns 200 { player } when player belongs to the authenticated club', async () => {
      const updated: Player = { ...PLAYER_A, name: 'Alex Updated' };
      mockUpdatePlayer.mockResolvedValue(updated);
      const { PATCH } = await import('@/app/api/players/[id]/route');

      const response = await PATCH(
        makeJsonRequest('http://localhost:3000/api/players/player-a-1', 'PATCH', {
          name: 'Alex Updated',
          gender: 'MALE',
          defaultActive: false,
          sportLevels: { badminton: 5 },
        }),
        { params: Promise.resolve({ id: 'player-a-1' }) },
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ player: updated });
      expect(mockUpdatePlayer).toHaveBeenCalledWith('club-a', 'player-a-1', {
        name: 'Alex Updated',
        gender: 'MALE',
        defaultActive: false,
        sportLevels: { badminton: 5 },
      });
    });

    it('rejects out-of-range skill levels and invalid gender on PATCH with 400', async () => {
      const { PATCH } = await import('@/app/api/players/[id]/route');

      for (const badPatch of [
        { sportLevels: { badminton: 9 } },
        { sportLevels: { badminton: 0 } },
        { gender: 'UNKNOWN' },
        {},
      ]) {
        const response = await PATCH(
          makeJsonRequest('http://localhost:3000/api/players/player-a-1', 'PATCH', badPatch),
          { params: Promise.resolve({ id: 'player-a-1' }) },
        );
        expect(response.status).toBe(400);
      }
      expect(mockUpdatePlayer).not.toHaveBeenCalled();
    });

    it('returns 401 when unauthenticated', async () => {
      mockRequireClubContext.mockRejectedValue(new MockUnauthorizedError());
      const { PATCH } = await import('@/app/api/players/[id]/route');

      const response = await PATCH(
        makeJsonRequest('http://localhost:3000/api/players/player-a-1', 'PATCH', {
          name: 'Test',
        }),
        { params: Promise.resolve({ id: 'player-a-1' }) },
      );
      expect(response.status).toBe(401);
      expect(mockUpdatePlayer).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/players/[id]', () => {
    it('passes club.id from requireClubContext() into archivePlayer and returns 404 when player belongs to another club', async () => {
      mockArchivePlayer.mockResolvedValue(null);
      const { DELETE } = await import('@/app/api/players/[id]/route');

      const response = await DELETE(
        new Request('http://localhost:3000/api/players/player-from-club-b?clubId=club-b', {
          method: 'DELETE',
        }),
        { params: Promise.resolve({ id: 'player-from-club-b' }) },
      );

      expect(response.status).toBe(404);
      expect(mockArchivePlayer).toHaveBeenCalledWith('club-a', 'player-from-club-b');
    });

    it('archives an owned player and returns 200 { player }', async () => {
      const archived: Player = { ...PLAYER_A, archived: true };
      mockArchivePlayer.mockResolvedValue(archived);
      const { DELETE } = await import('@/app/api/players/[id]/route');

      const response = await DELETE(
        new Request('http://localhost:3000/api/players/player-a-1', {
          method: 'DELETE',
        }),
        { params: Promise.resolve({ id: 'player-a-1' }) },
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ player: archived });
      expect(mockArchivePlayer).toHaveBeenCalledWith('club-a', 'player-a-1');
    });
  });

  describe('POST /api/players/import', () => {
    it('validates sportId, required gender, and level 1..7 on every row', async () => {
      const { POST } = await import('@/app/api/players/import/route');

      for (const badBody of [
        { sportId: 'tennis', rows: [{ name: 'A', gender: 'MALE', level: 3 }] },
        { sportId: 'badminton', rows: [] },
        { sportId: 'badminton', rows: [{ name: 'A', gender: 'X', level: 3 }] },
        { sportId: 'badminton', rows: [{ name: 'A', gender: 'FEMALE', level: 8 }] },
      ]) {
        const response = await POST(
          makeJsonRequest('http://localhost:3000/api/players/import', 'POST', badBody),
        );
        expect(response.status).toBe(400);
      }
      expect(mockBulkImportPlayers).not.toHaveBeenCalled();
    });

    it('scopes bulk import strictly to club.id from session', async () => {
      mockBulkImportPlayers.mockResolvedValue([PLAYER_A]);
      const { POST } = await import('@/app/api/players/import/route');

      const response = await POST(
        makeJsonRequest('http://localhost:3000/api/players/import', 'POST', {
          clubId: 'club-spoofed',
          sportId: 'badminton',
          rows: [{ name: 'Alex Rivera', gender: 'MALE', level: 4 }],
        }),
      );

      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual({ players: [PLAYER_A] });
      expect(mockBulkImportPlayers).toHaveBeenCalledWith('club-a', 'badminton', [
        { name: 'Alex Rivera', gender: 'MALE', level: 4 },
      ]);
    });
  });

  describe('GET /api/history & GET /api/leaderboard', () => {
    it('scopes match history strictly to club.id and passes filters', async () => {
      mockListClubMatches.mockResolvedValue([MATCH_A]);
      const { GET } = await import('@/app/api/history/route');

      const response = await GET(
        new Request(
          'http://localhost:3000/api/history?clubId=club-evil&sportId=badminton&sessionId=session-a-1',
        ),
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ matches: [MATCH_A] });
      expect(mockListClubMatches).toHaveBeenCalledWith('club-a', {
        sportId: 'badminton',
        sessionId: 'session-a-1',
      });
    });

    it('scopes leaderboard strictly to club.id and passes sport/timeframe/session filters', async () => {
      const entry = {
        playerId: 'player-a-1',
        playerName: 'Alex Rivera',
        gamesPlayed: 10,
        wins: 7,
        losses: 3,
        winRate: 70,
        currentLevel: 4,
      };
      mockGetSportLeaderboard.mockResolvedValue([entry]);
      const { GET } = await import('@/app/api/leaderboard/route');

      const response = await GET(
        new Request(
          'http://localhost:3000/api/leaderboard?clubId=club-evil&sportId=pickleball&timeframe=30d',
        ),
      );
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ leaderboard: [entry] });
      expect(mockGetSportLeaderboard).toHaveBeenCalledWith('club-a', {
        sportId: 'pickleball',
        timeframe: '30d',
      });
    });

    it('rejects unknown sportId or invalid timeframe with 400', async () => {
      const { GET: getHistory } = await import('@/app/api/history/route');
      const { GET: getLeaderboard } = await import('@/app/api/leaderboard/route');

      const res1 = await getHistory(
        new Request('http://localhost:3000/api/history?sportId=tennis'),
      );
      expect(res1.status).toBe(400);

      const res2 = await getLeaderboard(
        new Request('http://localhost:3000/api/leaderboard?timeframe=7d'),
      );
      expect(res2.status).toBe(400);
    });

    it('maps Postgres 22P02 invalid identifier errors to 400 on history/leaderboard and 404 on /api/players/[id]', async () => {
      const { PATCH, DELETE } = await import('@/app/api/players/[id]/route');
      const { GET: getHistory } = await import('@/app/api/history/route');
      const { GET: getLeaderboard } = await import('@/app/api/leaderboard/route');

      mockUpdatePlayer.mockRejectedValueOnce({ code: '22P02' });
      const patchRes = await PATCH(
        makeJsonRequest('http://localhost:3000/api/players/not-a-uuid', 'PATCH', {
          name: 'Test',
        }),
        { params: Promise.resolve({ id: 'not-a-uuid' }) },
      );
      expect(patchRes.status).toBe(404);
      await expect(patchRes.json()).resolves.toEqual({
        error: 'Player not found.',
      });

      mockArchivePlayer.mockRejectedValueOnce({ cause: { code: '22P02' } });
      const deleteRes = await DELETE(
        new Request('http://localhost:3000/api/players/not-a-uuid', {
          method: 'DELETE',
        }),
        { params: Promise.resolve({ id: 'not-a-uuid' }) },
      );
      expect(deleteRes.status).toBe(404);
      await expect(deleteRes.json()).resolves.toEqual({
        error: 'Player not found.',
      });

      mockListClubMatches.mockRejectedValueOnce({ code: '22P02' });
      const historyRes = await getHistory(
        new Request('http://localhost:3000/api/history?sessionId=not-a-uuid'),
      );
      expect(historyRes.status).toBe(400);
      await expect(historyRes.json()).resolves.toEqual({
        error: 'Invalid identifier format.',
      });

      mockGetSportLeaderboard.mockRejectedValueOnce({
        cause: { code: '22P02' },
      });
      const leaderboardRes = await getLeaderboard(
        new Request('http://localhost:3000/api/leaderboard?sessionId=not-a-uuid'),
      );
      expect(leaderboardRes.status).toBe(400);
      await expect(leaderboardRes.json()).resolves.toEqual({
        error: 'Invalid identifier format.',
      });
    });
  });
});

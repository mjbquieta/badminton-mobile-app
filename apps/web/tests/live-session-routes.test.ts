import type { Club, SessionBoardState } from '@matchly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireClubContext = vi.fn();
const mockGetSessionBoard = vi.fn();
const mockEndSession = vi.fn();
const mockAddSessionCourt = vi.fn();
const mockUpdateSessionCourt = vi.fn();
const mockPromoteQueueItemToCourt = vi.fn();
const mockFinishCourtMatch = vi.fn();
const mockCreateManualQueueItem = vi.fn();
const mockAddPaddleToStackItem = vi.fn();
const mockReorderQueueItems = vi.fn();
const mockRemoveQueueItem = vi.fn();
const mockSuggestNextQueueItem = vi.fn();
const mockSwapQueuePlayerWithDisposition = vi.fn();
const mockAddWalkInPlayer = vi.fn();
const mockToggleSessionPlayerStatus = vi.fn();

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
  sessionsRepo: {
    getSessionBoard: mockGetSessionBoard,
    endSession: mockEndSession,
  },
  queueActionsRepo: {
    addSessionCourt: mockAddSessionCourt,
    updateSessionCourt: mockUpdateSessionCourt,
    promoteQueueItemToCourt: mockPromoteQueueItemToCourt,
    finishCourtMatch: mockFinishCourtMatch,
    createManualQueueItem: mockCreateManualQueueItem,
    addPaddleToStackItem: mockAddPaddleToStackItem,
    reorderQueueItems: mockReorderQueueItems,
    removeQueueItem: mockRemoveQueueItem,
    suggestNextQueueItem: mockSuggestNextQueueItem,
    swapQueuePlayerWithDisposition: mockSwapQueuePlayerWithDisposition,
    addWalkInPlayer: mockAddWalkInPlayer,
    toggleSessionPlayerStatus: mockToggleSessionPlayerStatus,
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
  defaultCourtCount: 3,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const SAMPLE_BOARD: SessionBoardState = {
  session: {
    id: 'session-1',
    clubId: 'club-a',
    sportId: 'badminton',
    name: 'Friday Night Open Play',
    queueMode: 'skill-band',
    status: 'active',
    shareCode: 'ABC234',
    startedAt: 1700000000000,
    endedAt: null,
    createdAt: 1700000000000,
  },
  clubName: 'Club Alpha',
  levelScale: '7-tier',
  courts: [
    {
      id: 'court-1',
      sessionId: 'session-1',
      name: 'Court 1',
      format: 'doubles',
      skillBandMin: null,
      skillBandMax: null,
      activeMatchId: null,
      sortOrder: 0,
    },
  ],
  activeMatches: [],
  queueItems: [],
  sessionPlayers: [],
  players: [],
  recentMatches: [],
};

function makeJsonRequest(url: string, method: string, body: unknown): Request {
  return new Request(url, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('Live Session API routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireClubContext.mockResolvedValue({
      userId: 'user-a',
      club: CLUB_A,
    });
  });

  describe('POST /api/sessions/[id]/queue/[itemId]/swap (Laurie Flow validation)', () => {
    it('rejects missing or unknown disposition values with 400', async () => {
      const { POST } = await import(
        '@/app/api/sessions/[id]/queue/[itemId]/swap/route'
      );

      for (const payload of [
        { removedPlayerId: 'p1', replacementPlayerId: 'p2' },
        { removedPlayerId: 'p1', replacementPlayerId: 'p2', disposition: '' },
        { removedPlayerId: 'p1', replacementPlayerId: 'p2', disposition: 'drop' },
        { removedPlayerId: 'p1', replacementPlayerId: null, disposition: 'requeue' },
        { removedPlayerId: 'p1', replacementPlayerId: 'p2', disposition: null },
      ]) {
        const res = await POST(
          makeJsonRequest(
            'http://localhost:3000/api/sessions/session-1/queue/item-1/swap',
            'POST',
            payload,
          ),
          { params: Promise.resolve({ id: 'session-1', itemId: 'item-1' }) },
        );
        expect(res.status).toBe(400);
      }
      expect(mockSwapQueuePlayerWithDisposition).not.toHaveBeenCalled();
    });

    it('rejects missing removedPlayerId with 400', async () => {
      const { POST } = await import(
        '@/app/api/sessions/[id]/queue/[itemId]/swap/route'
      );

      const res = await POST(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/queue/item-1/swap',
          'POST',
          { replacementPlayerId: 'p2', disposition: 'queue_next' },
        ),
        { params: Promise.resolve({ id: 'session-1', itemId: 'item-1' }) },
      );
      expect(res.status).toBe(400);
      expect(mockSwapQueuePlayerWithDisposition).not.toHaveBeenCalled();
    });

    it.each(['queue_next', 'queue_last', 'pause_away'] as const)(
      'accepts valid disposition "%s" and returns updated board',
      async (disposition) => {
        mockSwapQueuePlayerWithDisposition.mockResolvedValue(SAMPLE_BOARD);
        const { POST } = await import(
          '@/app/api/sessions/[id]/queue/[itemId]/swap/route'
        );

        const res = await POST(
          makeJsonRequest(
            'http://localhost:3000/api/sessions/session-1/queue/item-1/swap',
            'POST',
            {
              removedPlayerId: 'p1',
              replacementPlayerId: disposition === 'pause_away' ? null : 'p5',
              disposition,
            },
          ),
          { params: Promise.resolve({ id: 'session-1', itemId: 'item-1' }) },
        );
        expect(res.status).toBe(200);
        await expect(res.json()).resolves.toEqual({ board: SAMPLE_BOARD });
        expect(mockSwapQueuePlayerWithDisposition).toHaveBeenCalledWith(
          'club-a',
          'session-1',
          {
            targetQueueItemId: 'item-1',
            removedPlayerId: 'p1',
            replacementPlayerId: disposition === 'pause_away' ? null : 'p5',
            disposition,
          },
        );
      },
    );
  });

  describe('POST /api/sessions/[id]/courts/[courtId]/finish', () => {
    it('allows fast scoreless finish with an empty request body', async () => {
      mockFinishCourtMatch.mockResolvedValue(SAMPLE_BOARD);
      const { POST } = await import(
        '@/app/api/sessions/[id]/courts/[courtId]/finish/route'
      );

      const res = await POST(
        new Request(
          'http://localhost:3000/api/sessions/session-1/courts/court-1/finish',
          { method: 'POST' },
        ),
        { params: Promise.resolve({ id: 'session-1', courtId: 'court-1' }) },
      );
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ board: SAMPLE_BOARD });
      expect(mockFinishCourtMatch).toHaveBeenCalledWith('club-a', 'session-1', {
        courtId: 'court-1',
        scoreA: null,
        scoreB: null,
        winner: null,
      });
    });

    it('accepts optional scoreA, scoreB, and winner', async () => {
      mockFinishCourtMatch.mockResolvedValue(SAMPLE_BOARD);
      const { POST } = await import(
        '@/app/api/sessions/[id]/courts/[courtId]/finish/route'
      );

      const emptyJsonRes = await POST(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/courts/court-1/finish',
          'POST',
          {},
        ),
        { params: Promise.resolve({ id: 'session-1', courtId: 'court-1' }) },
      );
      expect(emptyJsonRes.status).toBe(200);

      const scoredRes = await POST(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/courts/court-1/finish',
          'POST',
          { scoreA: 21, scoreB: 18, winner: 'A' },
        ),
        { params: Promise.resolve({ id: 'session-1', courtId: 'court-1' }) },
      );
      expect(scoredRes.status).toBe(200);
      expect(mockFinishCourtMatch).toHaveBeenLastCalledWith(
        'club-a',
        'session-1',
        {
          courtId: 'court-1',
          scoreA: 21,
          scoreB: 18,
          winner: 'A',
        },
      );
    });

    it('rejects negative/non-integer scores or invalid winner with 400', async () => {
      const { POST } = await import(
        '@/app/api/sessions/[id]/courts/[courtId]/finish/route'
      );

      for (const bad of [
        { scoreA: -1, scoreB: 10 },
        { scoreA: 10.5, scoreB: 10 },
        { winner: 'C' },
      ]) {
        const res = await POST(
          makeJsonRequest(
            'http://localhost:3000/api/sessions/session-1/courts/court-1/finish',
            'POST',
            bad,
          ),
          { params: Promise.resolve({ id: 'session-1', courtId: 'court-1' }) },
        );
        expect(res.status).toBe(400);
      }
      expect(mockFinishCourtMatch).not.toHaveBeenCalled();
    });
  });

  describe('Cross-club isolation (404 when session is outside club.id)', () => {
    it('returns 404 on every live session route for cross-club or invalid IDs', async () => {
      mockGetSessionBoard.mockResolvedValue(null);
      mockEndSession.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockAddSessionCourt.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockUpdateSessionCourt.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockPromoteQueueItemToCourt.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockFinishCourtMatch.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockCreateManualQueueItem.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockAddPaddleToStackItem.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockReorderQueueItems.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockRemoveQueueItem.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockSuggestNextQueueItem.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockSwapQueuePlayerWithDisposition.mockRejectedValue(
        new MockNotFoundError('Session not found'),
      );
      mockAddWalkInPlayer.mockRejectedValue(new MockNotFoundError('Session not found'));
      mockToggleSessionPlayerStatus.mockRejectedValue(
        new MockNotFoundError('Session not found'),
      );

      const sessionRoute = await import('@/app/api/sessions/[id]/route');
      const endRoute = await import('@/app/api/sessions/[id]/end/route');
      const courtsRoute = await import('@/app/api/sessions/[id]/courts/route');
      const startRoute = await import(
        '@/app/api/sessions/[id]/courts/[courtId]/start/route'
      );
      const finishRoute = await import(
        '@/app/api/sessions/[id]/courts/[courtId]/finish/route'
      );
      const queueRoute = await import('@/app/api/sessions/[id]/queue/route');
      const suggestRoute = await import(
        '@/app/api/sessions/[id]/queue/suggest/route'
      );
      const swapRoute = await import(
        '@/app/api/sessions/[id]/queue/[itemId]/swap/route'
      );
      const playersRoute = await import('@/app/api/sessions/[id]/players/route');
      const playerRoute = await import(
        '@/app/api/sessions/[id]/players/[playerId]/route'
      );

      const base = 'http://localhost:3000/api/sessions/foreign-session';
      const idParams = { params: Promise.resolve({ id: 'foreign-session' }) };
      const courtParams = {
        params: Promise.resolve({ id: 'foreign-session', courtId: 'court-1' }),
      };
      const itemParams = {
        params: Promise.resolve({ id: 'foreign-session', itemId: 'item-1' }),
      };
      const playerParams = {
        params: Promise.resolve({ id: 'foreign-session', playerId: 'player-1' }),
      };

      const responses = await Promise.all([
        sessionRoute.GET(new Request(base), idParams),
        endRoute.POST(new Request(`${base}/end`, { method: 'POST' }), idParams),
        courtsRoute.POST(
          makeJsonRequest(`${base}/courts`, 'POST', { name: 'Court 4' }),
          idParams,
        ),
        courtsRoute.PATCH(
          makeJsonRequest(`${base}/courts`, 'PATCH', {
            courtId: 'court-1',
            name: 'Court 1A',
          }),
          idParams,
        ),
        startRoute.POST(
          makeJsonRequest(`${base}/courts/court-1/start`, 'POST', {}),
          courtParams,
        ),
        finishRoute.POST(
          makeJsonRequest(`${base}/courts/court-1/finish`, 'POST', {}),
          courtParams,
        ),
        queueRoute.POST(
          makeJsonRequest(`${base}/queue`, 'POST', {
            kind: 'stack',
            format: 'doubles',
            skillBandLabel: 'Mix',
            skillBandMin: 1,
            skillBandMax: 7,
          }),
          idParams,
        ),
        queueRoute.PATCH(
          makeJsonRequest(`${base}/queue`, 'PATCH', {
            orderedItemIds: ['item-1'],
          }),
          idParams,
        ),
        queueRoute.PATCH(
          makeJsonRequest(`${base}/queue`, 'PATCH', {
            action: 'add_paddle',
            queueItemId: 'item-1',
            playerId: 'p1',
          }),
          idParams,
        ),
        queueRoute.DELETE(
          new Request(`${base}/queue?itemId=item-1`, { method: 'DELETE' }),
          idParams,
        ),
        suggestRoute.POST(
          makeJsonRequest(`${base}/queue/suggest`, 'POST', {
            skillBandMin: 3,
            skillBandMax: 4,
            skillBandLabel: 'Int – H.Int',
          }),
          idParams,
        ),
        swapRoute.POST(
          makeJsonRequest(`${base}/queue/item-1/swap`, 'POST', {
            removedPlayerId: 'p1',
            replacementPlayerId: 'p2',
            disposition: 'queue_next',
          }),
          itemParams,
        ),
        playersRoute.POST(
          makeJsonRequest(`${base}/players`, 'POST', {
            name: 'Walk-in',
            gender: 'FEMALE',
            level: 3,
          }),
          idParams,
        ),
        playerRoute.PATCH(
          makeJsonRequest(`${base}/players/player-1`, 'PATCH', {
            status: 'away',
          }),
          playerParams,
        ),
      ]);

      for (const res of responses) {
        expect(res.status).toBe(404);
      }

      // Also verify malformed UUID error (22P02) maps to 404
      mockGetSessionBoard.mockRejectedValueOnce({ code: '22P02' });
      const badUuidRes = await sessionRoute.GET(new Request(base), idParams);
      expect(badUuidRes.status).toBe(404);
    });
  });

  describe('Walk-in players & queue validation', () => {
    it('validates walk-in gender and level, and scopes strictly to club.id', async () => {
      mockAddWalkInPlayer.mockResolvedValue(SAMPLE_BOARD);
      const { POST } = await import('@/app/api/sessions/[id]/players/route');

      const badRes = await POST(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/players',
          'POST',
          { name: 'Sam', gender: 'OTHER', level: 3 },
        ),
        { params: Promise.resolve({ id: 'session-1' }) },
      );
      expect(badRes.status).toBe(400);

      const goodRes = await POST(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/players',
          'POST',
          { clubId: 'evil-club', name: 'Sam', gender: 'FEMALE', level: 4 },
        ),
        { params: Promise.resolve({ id: 'session-1' }) },
      );
      expect(goodRes.status).toBe(201);
      expect(mockAddWalkInPlayer).toHaveBeenCalledWith('club-a', 'session-1', {
        name: 'Sam',
        gender: 'FEMALE',
        level: 4,
        status: 'active',
      });
    });

    it('validates session player status toggle payload', async () => {
      mockToggleSessionPlayerStatus.mockResolvedValue(SAMPLE_BOARD);
      const { PATCH } = await import(
        '@/app/api/sessions/[id]/players/[playerId]/route'
      );

      const badRes = await PATCH(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/players/p1',
          'PATCH',
          { status: 'bench' },
        ),
        { params: Promise.resolve({ id: 'session-1', playerId: 'p1' }) },
      );
      expect(badRes.status).toBe(400);

      const goodRes = await PATCH(
        makeJsonRequest(
          'http://localhost:3000/api/sessions/session-1/players/p1',
          'PATCH',
          { status: 'away' },
        ),
        { params: Promise.resolve({ id: 'session-1', playerId: 'p1' }) },
      );
      expect(goodRes.status).toBe(200);
      expect(mockToggleSessionPlayerStatus).toHaveBeenCalledWith(
        'club-a',
        'session-1',
        'p1',
        'away',
      );
    });
  });
});

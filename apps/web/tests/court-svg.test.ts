import type { Club, QueueSession, SessionBoardState } from '@matchly/types';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireClubContext = vi.fn();
const mockListClubSessions = vi.fn();
const mockCreateSessionWithCourts = vi.fn();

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

class MockConflictError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'ConflictError';
  }
}

class MockNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = 'NotFoundError';
  }
}

class MockQueueValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'QueueValidationError';
  }
}

vi.mock('@/lib/session-guard', () => ({
  requireClubContext: mockRequireClubContext,
  UnauthorizedError: MockUnauthorizedError,
  ClubOnboardingRequiredError: MockClubOnboardingRequiredError,
}));

vi.mock('@matchly/db', () => ({
  sessionsRepo: {
    listClubSessions: mockListClubSessions,
    createSessionWithCourts: mockCreateSessionWithCourts,
  },
  ConflictError: MockConflictError,
  NotFoundError: MockNotFoundError,
  QueueValidationError: MockQueueValidationError,
}));

const SAMPLE_CLUB: Club = {
  id: 'club-1',
  ownerUserId: 'user-1',
  name: 'Court Studio Club',
  enabledSports: ['badminton', 'pickleball'],
  levelScale: '7-tier',
  defaultCourtCount: 3,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

const SAMPLE_SESSION: QueueSession = {
  id: 'session-1',
  clubId: 'club-1',
  sportId: 'badminton',
  name: 'Friday Night Badminton',
  queueMode: 'skill-band',
  status: 'active',
  shareCode: 'ABC234',
  startedAt: 1700000000000,
  endedAt: null,
  createdAt: 1700000000000,
};

function makeBoard(overrides: Partial<QueueSession> = {}): SessionBoardState {
  const session: QueueSession = { ...SAMPLE_SESSION, ...overrides };
  return {
    session,
    clubName: SAMPLE_CLUB.name,
    levelScale: SAMPLE_CLUB.levelScale,
    courts: [
      {
        id: 'court-1',
        sessionId: session.id,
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
}

function makeJsonRequest(method: string, body: unknown): Request {
  return new Request('http://localhost:3000/api/sessions', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('SportCourtSvg registry mapping', () => {
  it('renders authentic Badminton emerald court geometry and dimmed variant', async () => {
    const { SportCourtSvg } = await import('@/components/courts/SportCourtSvg');

    const activeHtml = renderToStaticMarkup(
      React.createElement(SportCourtSvg, { sportId: 'badminton' }),
    );
    expect(activeHtml).toContain('data-court-svg="badminton"');
    expect(activeHtml).toContain('#1F7A4C');
    expect(activeHtml).toContain('stroke-dasharray');

    const dimmedHtml = renderToStaticMarkup(
      React.createElement(SportCourtSvg, { sportId: 'badminton', dimmed: true }),
    );
    expect(dimmedHtml).toContain('#185C3A');
  });

  it('renders authentic Pickleball Pro Blue + Clay Kitchen geometry and dimmed variant', async () => {
    const { SportCourtSvg } = await import('@/components/courts/SportCourtSvg');

    const activeHtml = renderToStaticMarkup(
      React.createElement(SportCourtSvg, { sportId: 'pickleball' }),
    );
    expect(activeHtml).toContain('data-court-svg="pickleball"');
    expect(activeHtml).toContain('#2563A6');
    expect(activeHtml).toContain('#C2592B');
    expect(activeHtml).toContain('stroke-dasharray');

    const dimmedHtml = renderToStaticMarkup(
      React.createElement(SportCourtSvg, { sportId: 'pickleball', dimmed: true }),
    );
    expect(dimmedHtml).toContain('#1D4E80');
    expect(dimmedHtml).toContain('#9A4522');
  });

  it('falls back gracefully for a future registered sport key and unknown sport IDs', async () => {
    const core = await import('@matchly/core');
    const mutableRegistry = core.SPORT_REGISTRY as Record<string, unknown>;
    const originalHadPadel = Object.prototype.hasOwnProperty.call(
      mutableRegistry,
      'padel',
    );
    const spy = vi.spyOn(core, 'getSportDefinition').mockImplementation((id) => {
      if (id === 'padel') {
        return {
          id: 'padel',
          name: 'Padel',
          accentTheme: 'emerald',
          defaultTargetScore: 6,
          supportedFormats: ['doubles'],
          defaultFormat: 'doubles',
          supportedQueueModes: ['paddle-stack'],
          defaultQueueMode: 'paddle-stack',
          courtSvgKey: 'padel',
        };
      }
      throw new core.UnknownSportError(id);
    });

    try {
      const { SportCourtSvg } = await import('@/components/courts/SportCourtSvg');

      const futureHtml = renderToStaticMarkup(
        React.createElement(SportCourtSvg, { sportId: 'padel' }),
      );
      expect(futureHtml).toContain('<svg');
      expect(futureHtml).toContain('data-court-svg="fallback"');
      expect(futureHtml).toContain('stroke-dasharray');

      const unknownHtml = renderToStaticMarkup(
        React.createElement(SportCourtSvg, { sportId: 'unregistered-sport' }),
      );
      expect(unknownHtml).toContain('<svg');
      expect(unknownHtml).toContain('data-court-svg="fallback"');
    } finally {
      spy.mockRestore();
      if (!originalHadPadel) {
        delete mutableRegistry.padel;
      }
    }
  });
});

describe('CourtCard rendering', () => {
  it('renders live match pills, compact level tags, MM:SS timer, and Finish Match button', async () => {
    const { CourtCard } = await import('@/components/courts/CourtCard');

    const startedAt = 1_700_000_000_000;
    const html = renderToStaticMarkup(
      React.createElement(CourtCard, {
        sportId: 'badminton',
        court: {
          id: 'court-1',
          name: 'Court 1',
          format: 'doubles',
          skillBandMin: 3,
          skillBandMax: 4,
        },
        activeMatch: {
          id: 'match-1',
          format: 'doubles',
          teamA: [
            { id: 'p1', name: 'Alex Tan', level: 3 },
            { id: 'p2', name: 'Mia Lee', level: 4 },
          ],
          teamB: [
            { id: 'p3', name: 'Noah Cruz', level: 4 },
            { id: 'p4', name: 'Zoe Lim', level: 3 },
          ],
          startedAt,
        },
        nowMs: startedAt + 247_000,
        onFinish: () => undefined,
      }),
    );

    expect(html).toContain('Court 1');
    expect(html).toContain('04:07');
    expect(html).toContain('Alex Tan');
    expect(html).toContain('Mia Lee');
    expect(html).toContain('Noah Cruz');
    expect(html).toContain('Zoe Lim');
    expect(html).toContain('Int');
    expect(html).toContain('H.Int');
    expect(html).toContain('Finish Match');
  });

  it('hides Finish Match footer when readOnly and renders open CTA when available', async () => {
    const { CourtCard } = await import('@/components/courts/CourtCard');

    const liveTvHtml = renderToStaticMarkup(
      React.createElement(CourtCard, {
        sportId: 'pickleball',
        court: {
          id: 'court-2',
          name: 'Court 2',
          format: 'singles',
          skillBandMin: null,
          skillBandMax: null,
        },
        activeMatch: {
          id: 'match-2',
          format: 'singles',
          teamA: [{ id: 'p1', name: 'Sam', level: 5 }],
          teamB: [{ id: 'p2', name: 'Kai', level: 5 }],
          startedAt: 1_700_000_000_000,
        },
        nowMs: 1_700_000_065_000,
        readOnly: true,
        onFinish: () => undefined,
      }),
    );

    expect(liveTvHtml).toContain('01:05');
    expect(liveTvHtml).toContain('Sam');
    expect(liveTvHtml).toContain('Kai');
    expect(liveTvHtml).not.toContain('Finish Match');

    const openHtml = renderToStaticMarkup(
      React.createElement(CourtCard, {
        sportId: 'pickleball',
        court: {
          id: 'court-3',
          name: 'Court 3',
          format: 'doubles',
          skillBandMin: null,
          skillBandMax: null,
        },
        activeMatch: null,
        nextQueueLabel: 'Load Stack #1 →',
        onStartNext: () => undefined,
      }),
    );

    expect(openHtml).toContain('#1D4E80');
    expect(openHtml).toContain('Load Stack #1 →');
  });

  it('normalizes player levels and skill-band pins for 4-tier scale and renders - for unrated players', async () => {
    const { CourtCard } = await import('@/components/courts/CourtCard');

    const html = renderToStaticMarkup(
      React.createElement(CourtCard, {
        sportId: 'badminton',
        levelScale: '4-tier',
        court: {
          id: 'court-4tier',
          name: 'Court 4',
          format: 'doubles',
          skillBandMin: 2,
          skillBandMax: 4,
        },
        activeMatch: {
          id: 'match-4tier',
          format: 'doubles',
          teamA: [
            { id: 'p1', name: 'Alex Tan', level: 4 },
            { id: 'p2', name: 'Unrated Guest', level: null },
          ],
          teamB: [
            { id: 'p3', name: 'Noah Cruz', level: 2 },
            { id: 'p4', name: 'Zoe Lim', level: 6 },
          ],
          startedAt: 1_700_000_000_000,
        },
        nowMs: 1_700_000_030_000,
        readOnly: true,
      }),
    );

    expect(html).toContain('Beg–Int');
    expect(html).not.toContain('H.Int');
    expect(html).not.toContain('H.Beg');
    expect(html).not.toContain('H.Adv');
    expect(html).toContain('Int');
    expect(html).toContain('Beg');
    expect(html).toContain('Adv');
    expect(html).toContain('Unrated Guest');
    expect(html).toContain('>-<');
  });
});

describe('/api/sessions route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireClubContext.mockResolvedValue({
      userId: 'user-1',
      club: SAMPLE_CLUB,
    });
  });

  describe('GET /api/sessions', () => {
    it('returns 401 when unauthenticated', async () => {
      mockRequireClubContext.mockRejectedValue(new MockUnauthorizedError());
      const { GET } = await import('@/app/api/sessions/route');

      const response = await GET(new Request('http://localhost:3000/api/sessions'));
      expect(response.status).toBe(401);
    });

    it('returns { sessions } for the authenticated club', async () => {
      mockListClubSessions.mockResolvedValue([SAMPLE_SESSION]);
      const { GET } = await import('@/app/api/sessions/route');

      const response = await GET(new Request('http://localhost:3000/api/sessions'));
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        sessions: [SAMPLE_SESSION],
      });
      expect(mockListClubSessions).toHaveBeenCalledWith('club-1');
    });
  });

  describe('POST /api/sessions', () => {
    it('rejects a sportId not in SPORT_REGISTRY with 400', async () => {
      const { POST } = await import('@/app/api/sessions/route');

      const response = await POST(
        makeJsonRequest('POST', {
          sportId: 'tennis',
          name: 'Invalid Sport Session',
          courts: [{ name: 'Court 1', format: 'doubles' }],
        }),
      );

      expect(response.status).toBe(400);
      expect(mockCreateSessionWithCourts).not.toHaveBeenCalled();
    });

    it('rejects courts.length < 1 with 400', async () => {
      const { POST } = await import('@/app/api/sessions/route');

      const response = await POST(
        makeJsonRequest('POST', {
          sportId: 'badminton',
          name: 'No Courts',
          courts: [],
        }),
      );

      expect(response.status).toBe(400);
      expect(mockCreateSessionWithCourts).not.toHaveBeenCalled();
    });

    it('rejects invalid skill-band pin bounds with 400', async () => {
      const { POST } = await import('@/app/api/sessions/route');

      for (const court of [
        { name: 'Court 1', skillBandMin: 3, skillBandMax: null },
        { name: 'Court 1', skillBandMin: 5, skillBandMax: 3 },
      ]) {
        const response = await POST(
          makeJsonRequest('POST', {
            sportId: 'badminton',
            name: 'Bad Pin',
            courts: [court],
          }),
        );
        expect(response.status).toBe(400);
      }
      expect(mockCreateSessionWithCourts).not.toHaveBeenCalled();
    });

    it('defaults queueMode to the sport defaultQueueMode when omitted', async () => {
      const badmintonBoard = makeBoard({
        sportId: 'badminton',
        queueMode: 'skill-band',
      });
      const pickleballBoard = makeBoard({
        id: 'session-2',
        sportId: 'pickleball',
        name: 'Saturday Pickleball',
        queueMode: 'paddle-stack',
      });
      mockCreateSessionWithCourts
        .mockResolvedValueOnce(badmintonBoard)
        .mockResolvedValueOnce(pickleballBoard);

      const { POST } = await import('@/app/api/sessions/route');

      const badmintonRes = await POST(
        makeJsonRequest('POST', {
          sportId: 'badminton',
          name: 'Friday Night Badminton',
          courts: [{ name: 'Court 1', format: 'doubles' }],
          initialPlayers: [{ playerId: 'p1', status: 'active', level: 3 }],
        }),
      );
      expect(badmintonRes.status).toBe(201);
      expect(mockCreateSessionWithCourts).toHaveBeenNthCalledWith(1, 'club-1', {
        sportId: 'badminton',
        name: 'Friday Night Badminton',
        queueMode: 'skill-band',
        courts: [
          {
            name: 'Court 1',
            format: 'doubles',
            skillBandMin: null,
            skillBandMax: null,
          },
        ],
        initialPlayers: [{ playerId: 'p1', status: 'active', level: 3 }],
      });

      const pickleballRes = await POST(
        makeJsonRequest('POST', {
          sportId: 'pickleball',
          name: 'Saturday Pickleball',
          courts: [{ name: 'Court 1' }],
        }),
      );
      expect(pickleballRes.status).toBe(201);
      expect(mockCreateSessionWithCourts).toHaveBeenNthCalledWith(2, 'club-1', {
        sportId: 'pickleball',
        name: 'Saturday Pickleball',
        queueMode: 'paddle-stack',
        courts: [
          {
            name: 'Court 1',
            format: 'doubles',
            skillBandMin: null,
            skillBandMax: null,
          },
        ],
        initialPlayers: [],
      });
    });

    it('preserves a supported explicit queueMode override and rejects unsupported modes', async () => {
      const board = makeBoard({
        sportId: 'pickleball',
        queueMode: 'skill-band',
      });
      mockCreateSessionWithCourts.mockResolvedValue(board);

      const { POST } = await import('@/app/api/sessions/route');

      const rejected = await POST(
        makeJsonRequest('POST', {
          sportId: 'badminton',
          name: 'Invalid Paddle Badminton',
          queueMode: 'paddle-stack',
          courts: [{ name: 'Court 1' }],
        }),
      );
      expect(rejected.status).toBe(400);
      expect(mockCreateSessionWithCourts).not.toHaveBeenCalled();

      const response = await POST(
        makeJsonRequest('POST', {
          sportId: 'pickleball',
          name: 'Skill-Band Pickleball',
          queueMode: 'skill-band',
          courts: [{ name: 'Court 1', skillBandMin: 3, skillBandMax: 4 }],
        }),
      );

      expect(response.status).toBe(201);
      expect(mockCreateSessionWithCourts).toHaveBeenCalledWith('club-1', {
        sportId: 'pickleball',
        name: 'Skill-Band Pickleball',
        queueMode: 'skill-band',
        courts: [
          {
            name: 'Court 1',
            format: 'doubles',
            skillBandMin: 3,
            skillBandMax: 4,
          },
        ],
        initialPlayers: [],
      });
    });
  });
});

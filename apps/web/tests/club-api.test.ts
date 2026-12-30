import type { Club } from '@matchly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequireAuthenticatedUser = vi.fn();
const mockGetClubByOwner = vi.fn();
const mockCreateClub = vi.fn();
const mockUpdateClub = vi.fn();

class MockUnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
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

class MockQueueValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'QueueValidationError';
  }
}

vi.mock('@/lib/session-guard', () => ({
  requireAuthenticatedUser: mockRequireAuthenticatedUser,
  UnauthorizedError: MockUnauthorizedError,
}));

vi.mock('@matchly/db', () => ({
  clubsRepo: {
    getClubByOwner: mockGetClubByOwner,
    createClub: mockCreateClub,
    updateClub: mockUpdateClub,
  },
  ConflictError: MockConflictError,
  QueueValidationError: MockQueueValidationError,
}));

const SAMPLE_CLUB: Club = {
  id: 'club-1',
  ownerUserId: 'user-1',
  name: 'Metro Rally Club',
  enabledSports: ['badminton', 'pickleball'],
  levelScale: '7-tier',
  defaultCourtCount: 4,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

function makeJsonRequest(method: string, body: unknown): Request {
  return new Request('http://localhost:3000/api/club', {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/club route handlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({
      userId: 'user-1',
      email: 'qm@example.com',
    });
    mockGetClubByOwner.mockResolvedValue(null);
  });

  describe('GET /api/club', () => {
    it('returns 401 when unauthenticated', async () => {
      mockRequireAuthenticatedUser.mockRejectedValue(
        new MockUnauthorizedError(),
      );
      const { GET } = await import('@/app/api/club/route');

      const response = await GET(new Request('http://localhost:3000/api/club'));
      expect(response.status).toBe(401);
    });

    it('returns { club: null } when user has not completed onboarding', async () => {
      mockGetClubByOwner.mockResolvedValue(null);
      const { GET } = await import('@/app/api/club/route');

      const response = await GET(new Request('http://localhost:3000/api/club'));
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ club: null });
    });

    it('returns { club } for the authenticated owner', async () => {
      mockGetClubByOwner.mockResolvedValue(SAMPLE_CLUB);
      const { GET } = await import('@/app/api/club/route');

      const response = await GET(new Request('http://localhost:3000/api/club'));
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ club: SAMPLE_CLUB });
    });
  });

  describe('POST /api/club', () => {
    it('rejects empty enabledSports array with 400', async () => {
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: 'Metro Rally Club',
          enabledSports: [],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(400);
      expect(mockCreateClub).not.toHaveBeenCalled();
    });

    it('rejects unregistered sport IDs with 400', async () => {
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: 'Metro Rally Club',
          enabledSports: ['badminton', 'tennis'],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(400);
      expect(mockCreateClub).not.toHaveBeenCalled();
    });

    it('rejects defaultCourtCount < 1 or > 20 or non-integer with 400', async () => {
      const { POST } = await import('@/app/api/club/route');

      for (const badCount of [0, -1, 21, 2.5]) {
        const response = await POST(
          makeJsonRequest('POST', {
            name: 'Metro Rally Club',
            enabledSports: ['badminton'],
            levelScale: '7-tier',
            defaultCourtCount: badCount,
          }),
        );
        expect(response.status).toBe(400);
      }
      expect(mockCreateClub).not.toHaveBeenCalled();
    });

    it('rejects empty club name with 400', async () => {
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: '   ',
          enabledSports: ['badminton'],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(400);
      expect(mockCreateClub).not.toHaveBeenCalled();
    });

    it('maps Postgres unique violation (23505) on clubs.name to 409 Conflict', async () => {
      mockCreateClub.mockRejectedValue({
        code: '23505',
        constraint: 'clubs_name_lower_unique',
      });
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: 'metro rally club',
          enabledSports: ['badminton'],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        error: 'Club name is already taken.',
      });
    });

    it('maps ConflictError from clubsRepo.createClub to 409 Conflict', async () => {
      mockCreateClub.mockRejectedValue(
        new MockConflictError('Club name is already taken.', '23505'),
      );
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: 'metro rally club',
          enabledSports: ['badminton'],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        error: 'Club name is already taken.',
      });
    });

    it('returns 409 when the authenticated user already owns a club', async () => {
      mockGetClubByOwner.mockResolvedValue(SAMPLE_CLUB);
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: 'Second Club',
          enabledSports: ['badminton'],
          levelScale: '7-tier',
          defaultCourtCount: 2,
        }),
      );

      expect(response.status).toBe(409);
      expect(mockCreateClub).not.toHaveBeenCalled();
    });

    it('creates club and returns 201 { club } with deduplicated sports', async () => {
      mockCreateClub.mockResolvedValue(SAMPLE_CLUB);
      const { POST } = await import('@/app/api/club/route');

      const response = await POST(
        makeJsonRequest('POST', {
          name: '  Metro Rally Club  ',
          enabledSports: ['badminton', 'pickleball', 'badminton'],
          levelScale: '7-tier',
          defaultCourtCount: 4,
        }),
      );

      expect(response.status).toBe(201);
      await expect(response.json()).resolves.toEqual({ club: SAMPLE_CLUB });
      expect(mockCreateClub).toHaveBeenCalledWith({
        ownerUserId: 'user-1',
        name: 'Metro Rally Club',
        enabledSports: ['badminton', 'pickleball'],
        levelScale: '7-tier',
        defaultCourtCount: 4,
      });
    });
  });

  describe('PATCH /api/club', () => {
    it('rejects empty patch, empty enabledSports, or out-of-range court count with 400', async () => {
      mockGetClubByOwner.mockResolvedValue(SAMPLE_CLUB);
      const { PATCH } = await import('@/app/api/club/route');

      for (const payload of [
        {},
        { enabledSports: [] },
        { enabledSports: ['padel'] },
        { defaultCourtCount: 0 },
        { defaultCourtCount: 25 },
      ]) {
        const response = await PATCH(makeJsonRequest('PATCH', payload));
        expect(response.status).toBe(400);
      }
      expect(mockUpdateClub).not.toHaveBeenCalled();
    });

    it('returns 404 when authenticated user has no club to update', async () => {
      mockGetClubByOwner.mockResolvedValue(null);
      const { PATCH } = await import('@/app/api/club/route');

      const response = await PATCH(
        makeJsonRequest('PATCH', { defaultCourtCount: 3 }),
      );

      expect(response.status).toBe(404);
      expect(mockUpdateClub).not.toHaveBeenCalled();
    });

    it('updates club settings and returns 200 { club }', async () => {
      const updatedClub: Club = {
        ...SAMPLE_CLUB,
        defaultCourtCount: 6,
        levelScale: '4-tier',
      };
      mockGetClubByOwner.mockResolvedValue(SAMPLE_CLUB);
      mockUpdateClub.mockResolvedValue(updatedClub);
      const { PATCH } = await import('@/app/api/club/route');

      const response = await PATCH(
        makeJsonRequest('PATCH', {
          defaultCourtCount: 6,
          levelScale: '4-tier',
        }),
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ club: updatedClub });
      expect(mockUpdateClub).toHaveBeenCalledWith('club-1', 'user-1', {
        defaultCourtCount: 6,
        levelScale: '4-tier',
      });
    });

    it('maps Postgres unique violation (23505) on update to 409 Conflict', async () => {
      mockGetClubByOwner.mockResolvedValue(SAMPLE_CLUB);
      mockUpdateClub.mockRejectedValue({
        cause: { code: '23505' },
      });
      const { PATCH } = await import('@/app/api/club/route');

      const response = await PATCH(
        makeJsonRequest('PATCH', { name: 'Taken Club Name' }),
      );

      expect(response.status).toBe(409);
      await expect(response.json()).resolves.toMatchObject({
        error: 'Club name is already taken.',
      });
    });
  });
});

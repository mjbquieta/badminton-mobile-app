import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Club } from '@matchly/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetSession = vi.fn();
const mockGetClubByOwner = vi.fn();
const mockHeaders = vi.fn();

vi.mock('@/lib/auth', () => ({
  auth: {
    api: {
      getSession: mockGetSession,
    },
  },
}));

vi.mock('@matchly/db', () => ({
  clubsRepo: {
    getClubByOwner: mockGetClubByOwner,
  },
}));

vi.mock('next/headers', () => ({
  headers: mockHeaders,
}));

const testDir = path.dirname(fileURLToPath(import.meta.url));
const packageJsonPath = path.resolve(testDir, '../package.json');

describe('session-guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(new Headers());
  });

  it('throws UnauthorizedError (401) from requireClubContext when no session exists', async () => {
    mockGetSession.mockResolvedValue(null);

    const { requireClubContext, UnauthorizedError } = await import(
      '@/lib/session-guard'
    );

    await expect(requireClubContext()).rejects.toMatchObject({
      name: UnauthorizedError.name,
      status: 401,
    });
    expect(mockGetClubByOwner).not.toHaveBeenCalled();
  });

  it('throws ClubOnboardingRequiredError (409) when authenticated user has no club', async () => {
    mockGetSession.mockResolvedValue({
      user: { id: 'user-123', email: 'qm@example.com' },
    });
    mockGetClubByOwner.mockResolvedValue(null);

    const { requireClubContext, ClubOnboardingRequiredError } = await import(
      '@/lib/session-guard'
    );

    await expect(requireClubContext()).rejects.toMatchObject({
      name: ClubOnboardingRequiredError.name,
      status: 409,
    });
    expect(mockGetClubByOwner).toHaveBeenCalledWith('user-123');
  });

  it('returns userId and email from requireAuthenticatedUser when session exists', async () => {
    mockGetSession.mockResolvedValue({
      user: { id: 'user-123', email: 'qm@example.com' },
    });

    const { requireAuthenticatedUser } = await import('@/lib/session-guard');

    await expect(requireAuthenticatedUser()).resolves.toEqual({
      userId: 'user-123',
      email: 'qm@example.com',
    });
  });

  it('returns userId and club from requireClubContext when session and club exist', async () => {
    const club: Club = {
      id: 'club-1',
      ownerUserId: 'user-123',
      name: 'Metro Badminton Club',
      enabledSports: ['badminton', 'pickleball'],
      levelScale: '7-tier',
      defaultCourtCount: 4,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    };
    mockGetSession.mockResolvedValue({
      user: { id: 'user-123', email: 'qm@example.com' },
    });
    mockGetClubByOwner.mockResolvedValue(club);

    const { requireClubContext } = await import('@/lib/session-guard');

    await expect(requireClubContext()).resolves.toEqual({
      userId: 'user-123',
      club,
    });
  });
});

describe('apps/web/package.json dependencies', () => {
  it('contains zero firebase or redux dependencies', () => {
    const pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
    ];

    expect(
      allDeps.filter((name) => /firebase|redux/i.test(name)),
    ).toEqual([]);
  });
});

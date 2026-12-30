import { clubsRepo } from '@matchly/db';
import type { Club } from '@matchly/types';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth';

/** Thrown when a protected route or Server Component lacks a valid user session. */
export class UnauthorizedError extends Error {
  readonly status = 401;

  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

/** Thrown when an authenticated user has not completed club onboarding yet. */
export class ClubOnboardingRequiredError extends Error {
  readonly status = 409;

  constructor(message = 'Club onboarding is required') {
    super(message);
    this.name = 'ClubOnboardingRequiredError';
  }
}

/** Resolves the authenticated QueueMaster user or throws `UnauthorizedError` (401). */
export async function requireAuthenticatedUser(
  requestHeaders?: Headers,
): Promise<{ userId: string; email: string }> {
  const resolvedHeaders = requestHeaders ?? (await headers());
  const session = await auth.api.getSession({ headers: resolvedHeaders });

  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError();
  }

  return {
    userId: session.user.id,
    email: session.user.email,
  };
}

/**
 * Resolves the authenticated user and their owned club profile.
 * Throws `UnauthorizedError` (401) if signed out, or `ClubOnboardingRequiredError` (409)
 * if the user has not finished club onboarding.
 */
export async function requireClubContext(
  requestHeaders?: Headers,
): Promise<{ userId: string; club: Club }> {
  const { userId } = await requireAuthenticatedUser(requestHeaders);
  const club = await clubsRepo.getClubByOwner(userId);

  if (!club) {
    throw new ClubOnboardingRequiredError();
  }

  return { userId, club };
}

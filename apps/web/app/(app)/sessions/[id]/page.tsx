import { sessionsRepo } from '@matchly/db';
import { notFound, redirect } from 'next/navigation';
import { LiveSessionBoard } from '@/components/session/LiveSessionBoard';
import {
  ClubOnboardingRequiredError,
  requireClubContext,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

function isInvalidUuidError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const direct = (error as { code?: unknown }).code;
  if (direct === '22P02') {
    return true;
  }
  const cause = (error as { cause?: unknown }).cause;
  return Boolean(
    cause && typeof cause === 'object' && (cause as { code?: unknown }).code === '22P02',
  );
}

export default async function LiveSessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  let club;
  try {
    const context = await requireClubContext();
    club = context.club;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect('/login');
    }
    if (error instanceof ClubOnboardingRequiredError) {
      redirect('/onboarding');
    }
    throw error;
  }

  const { id } = await params;
  const sessionId = id?.trim();
  if (!sessionId) {
    notFound();
  }

  let board;
  try {
    board = await sessionsRepo.getSessionBoard(club.id, sessionId);
  } catch (error) {
    if (isInvalidUuidError(error)) {
      notFound();
    }
    throw error;
  }

  if (!board) {
    notFound();
  }

  return <LiveSessionBoard initialBoard={board} club={club} />;
}

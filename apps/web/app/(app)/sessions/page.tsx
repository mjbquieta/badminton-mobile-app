import { playersRepo, sessionsRepo } from '@matchly/db';
import { redirect } from 'next/navigation';
import { SessionsHubClient } from '@/components/session/SessionsHubClient';
import {
  ClubOnboardingRequiredError,
  requireClubContext,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export default async function SessionsPage() {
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

  const [sessions, rosterPlayers] = await Promise.all([
    sessionsRepo.listClubSessions(club.id),
    playersRepo.listClubPlayers(club.id, { includeArchived: false }),
  ]);

  return (
    <SessionsHubClient
      club={club}
      initialSessions={sessions}
      rosterPlayers={rosterPlayers}
    />
  );
}

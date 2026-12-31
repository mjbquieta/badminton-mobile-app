import { getSportDefinition } from '@matchly/core';
import { historyRepo, sessionsRepo } from '@matchly/db';
import { redirect } from 'next/navigation';
import { HistoryClient } from '@/components/HistoryClient';
import {
  ClubOnboardingRequiredError,
  requireClubContext,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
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

  const [matches, leaderboard, sessions] = await Promise.all([
    historyRepo.listClubMatches(club.id),
    historyRepo.getSportLeaderboard(club.id, { timeframe: 'all' }),
    sessionsRepo.listClubSessions(club.id),
  ]);

  const enabledSports = club.enabledSports.map((sportId) =>
    getSportDefinition(sportId),
  );

  return (
    <HistoryClient
      club={club}
      enabledSports={enabledSports}
      sessions={sessions}
      initialMatches={matches}
      initialLeaderboard={leaderboard}
    />
  );
}

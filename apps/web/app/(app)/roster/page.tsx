import { getSportDefinition } from '@matchly/core';
import { playersRepo } from '@matchly/db';
import { redirect } from 'next/navigation';
import { RosterClient } from '@/components/RosterClient';
import {
  ClubOnboardingRequiredError,
  requireClubContext,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export default async function RosterPage() {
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

  const players = await playersRepo.listClubPlayers(club.id, {
    includeArchived: true,
  });
  const enabledSports = club.enabledSports.map((sportId) =>
    getSportDefinition(sportId),
  );

  return (
    <RosterClient
      club={club}
      initialPlayers={players}
      enabledSports={enabledSports}
    />
  );
}

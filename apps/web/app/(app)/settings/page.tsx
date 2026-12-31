import { listSports } from '@matchly/core';
import { clubsRepo } from '@matchly/db';
import { redirect } from 'next/navigation';
import { SettingsClient } from '@/components/SettingsClient';
import {
  requireAuthenticatedUser,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  let userId: string;
  let userEmail: string;
  try {
    const user = await requireAuthenticatedUser();
    userId = user.userId;
    userEmail = user.email;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect('/login');
    }
    throw error;
  }

  const club = await clubsRepo.getClubByOwner(userId);
  if (!club) {
    redirect('/onboarding');
  }

  return (
    <SettingsClient club={club} userEmail={userEmail} sports={listSports()} />
  );
}

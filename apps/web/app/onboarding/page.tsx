import { listSports } from '@matchly/core';
import { clubsRepo } from '@matchly/db';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { OnboardingForm } from '@/components/OnboardingForm';
import { auth } from '@/lib/auth';
import {
  requireAuthenticatedUser,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

interface OnboardingPageProps {
  searchParams: Promise<{ clubName?: string | string[] }>;
}

export default async function OnboardingPage({
  searchParams,
}: OnboardingPageProps) {
  let userId: string;
  const requestHeaders = await headers();

  try {
    const user = await requireAuthenticatedUser(requestHeaders);
    userId = user.userId;
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      redirect('/login');
    }
    throw error;
  }

  const existingClub = await clubsRepo.getClubByOwner(userId);
  if (existingClub) {
    redirect('/sessions');
  }

  const resolvedParams = await searchParams;
  const paramClubName = Array.isArray(resolvedParams.clubName)
    ? resolvedParams.clubName[0]
    : resolvedParams.clubName;

  let initialClubName = paramClubName?.trim() ?? '';
  if (!initialClubName) {
    const session = await auth.api.getSession({ headers: requestHeaders });
    initialClubName = session?.user?.name?.trim() ?? '';
  }

  return (
    <OnboardingForm initialClubName={initialClubName} sports={listSports()} />
  );
}

import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import {
  ClubOnboardingRequiredError,
  requireClubContext,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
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

  return <AppShell club={club}>{children}</AppShell>;
}

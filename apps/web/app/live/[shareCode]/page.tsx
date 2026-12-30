import { sessionsRepo } from '@matchly/db';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LiveDisplayClient } from '@/components/live/LiveDisplayClient';
import { normalizeShareCode, sanitizeLiveProjection } from '@/lib/sse-hub';

export const dynamic = 'force-dynamic';

type LivePageProps = {
  params: Promise<{ shareCode: string }>;
};

export async function generateMetadata({
  params,
}: LivePageProps): Promise<Metadata> {
  const { shareCode } = await params;
  const normalized = normalizeShareCode(shareCode ?? '');
  if (!normalized) {
    return { title: 'Live Display Not Found' };
  }

  const projection = await sessionsRepo.getPublicLiveProjection(normalized);
  if (!projection) {
    return { title: 'Live Display Not Found' };
  }

  return {
    title: `${projection.sessionName} — Live`,
    description: `Live court scoreboard for ${projection.clubName} (${projection.sessionName}).`,
  };
}

/**
 * Public zero-login Live TV Display page.
 * Reads only the sanitized `LiveDisplayProjection` — never requires authentication
 * and never leaks private club, email, or gender fields.
 */
export default async function LiveDisplayPage({ params }: LivePageProps) {
  const { shareCode } = await params;
  const normalized = normalizeShareCode(shareCode ?? '');
  if (!normalized) {
    notFound();
  }

  const projection = await sessionsRepo.getPublicLiveProjection(normalized);
  if (!projection) {
    notFound();
  }

  return (
    <LiveDisplayClient initialProjection={sanitizeLiveProjection(projection)} />
  );
}

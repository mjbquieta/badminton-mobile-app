import { sessionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { normalizeShareCode, sanitizeLiveProjection } from '@/lib/sse-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};

/**
 * Public zero-login endpoint returning the sanitized `LiveDisplayProjection`
 * for a session share code (or `404` when not found).
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ shareCode: string }> },
): Promise<NextResponse> {
  try {
    const { shareCode } = await params;
    const normalized = normalizeShareCode(shareCode ?? '');
    if (!normalized) {
      return NextResponse.json(
        { error: 'Live session not found.' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const projection = await sessionsRepo.getPublicLiveProjection(normalized);
    if (!projection) {
      return NextResponse.json(
        { error: 'Live session not found.' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(sanitizeLiveProjection(projection), {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error('[api/live/[shareCode] GET] unexpected error', error);
    return NextResponse.json(
      { error: 'Unable to load live session.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

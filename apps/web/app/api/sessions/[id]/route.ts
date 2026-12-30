import { sessionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id } = await params;
    const sessionId = id?.trim();
    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID is required.' },
        { status: 400 },
      );
    }

    const board = await sessionsRepo.getSessionBoard(club.id, sessionId);
    if (!board) {
      return NextResponse.json(
        { error: 'Session not found.' },
        { status: 404 },
      );
    }

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id] GET', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session not found.',
    });
  }
}

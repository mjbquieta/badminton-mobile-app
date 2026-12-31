import { queueActionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  handleApiError,
  readJsonBody,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const toggleStatusSchema = z.object({
  status: z.enum(['active', 'away'], {
    errorMap: () => ({ message: 'Status must be active or away.' }),
  }),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; playerId: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id, playerId } = await params;
    const sessionId = id?.trim();
    const trimmedPlayerId = playerId?.trim();
    if (!sessionId || !trimmedPlayerId) {
      return NextResponse.json(
        { error: 'Session ID and player ID are required.' },
        { status: 400 },
      );
    }

    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = toggleStatusSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.toggleSessionPlayerStatus(
      club.id,
      sessionId,
      trimmedPlayerId,
      parsed.data.status,
    );

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      'api/sessions/[id]/players/[playerId] PATCH',
      {
        invalidIdStatus: 404,
        invalidIdMessage: 'Session or player not found.',
      },
    );
  }
}

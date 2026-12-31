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

const swapQueuePlayerSchema = z.object({
  removedPlayerId: z.string().trim().min(1, 'removedPlayerId is required.'),
  replacementPlayerId: z.string().trim().min(1).nullable().optional(),
  disposition: z.enum(['queue_next', 'queue_last', 'pause_away'], {
    errorMap: () => ({
      message:
        'A valid disposition is required: queue_next, queue_last, or pause_away.',
    }),
  }),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id, itemId } = await params;
    const sessionId = id?.trim();
    const targetQueueItemId = itemId?.trim();
    if (!sessionId || !targetQueueItemId) {
      return NextResponse.json(
        { error: 'Session ID and queue item ID are required.' },
        { status: 400 },
      );
    }

    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = swapQueuePlayerSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.swapQueuePlayerWithDisposition(
      club.id,
      sessionId,
      {
        targetQueueItemId,
        removedPlayerId: parsed.data.removedPlayerId,
        replacementPlayerId: parsed.data.replacementPlayerId ?? null,
        disposition: parsed.data.disposition,
      },
    );

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      'api/sessions/[id]/queue/[itemId]/swap POST',
      {
        invalidIdStatus: 404,
        invalidIdMessage: 'Session or queue item not found.',
      },
    );
  }
}

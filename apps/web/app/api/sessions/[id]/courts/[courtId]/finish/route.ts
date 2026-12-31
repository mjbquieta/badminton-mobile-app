import { queueActionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handleApiError, validationErrorResponse } from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const finishCourtSchema = z.object({
  scoreA: z
    .number({ invalid_type_error: 'scoreA must be an integer.' })
    .int('scoreA must be a whole number.')
    .min(0, 'scoreA cannot be negative.')
    .max(999, 'scoreA is too large.')
    .nullable()
    .optional(),
  scoreB: z
    .number({ invalid_type_error: 'scoreB must be an integer.' })
    .int('scoreB must be a whole number.')
    .min(0, 'scoreB cannot be negative.')
    .max(999, 'scoreB is too large.')
    .nullable()
    .optional(),
  winner: z.enum(['A', 'B']).nullable().optional(),
});

async function readOptionalJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const raw = await request.text();
    if (!raw.trim()) {
      return { ok: true, data: {} };
    }
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid JSON payload.' },
        { status: 400 },
      ),
    };
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; courtId: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id, courtId } = await params;
    const sessionId = id?.trim();
    const trimmedCourtId = courtId?.trim();
    if (!sessionId || !trimmedCourtId) {
      return NextResponse.json(
        { error: 'Session ID and court ID are required.' },
        { status: 400 },
      );
    }

    const body = await readOptionalJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = finishCourtSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.finishCourtMatch(club.id, sessionId, {
      courtId: trimmedCourtId,
      scoreA: parsed.data.scoreA ?? null,
      scoreB: parsed.data.scoreB ?? null,
      winner: parsed.data.winner ?? null,
    });

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(
      error,
      'api/sessions/[id]/courts/[courtId]/finish POST',
      {
        invalidIdStatus: 404,
        invalidIdMessage: 'Session or court not found.',
      },
    );
  }
}

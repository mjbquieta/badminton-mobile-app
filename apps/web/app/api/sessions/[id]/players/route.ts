import { queueActionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  genderSchema,
  handleApiError,
  readJsonBody,
  skillTierSchema,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const walkInPlayerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Player name is required.')
    .max(100, 'Player name must be 100 characters or fewer.'),
  gender: genderSchema,
  level: skillTierSchema,
  status: z.enum(['active', 'away']).default('active'),
});

export async function POST(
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

    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = walkInPlayerSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.addWalkInPlayer(club.id, sessionId, {
      name: parsed.data.name,
      gender: parsed.data.gender,
      level: parsed.data.level,
      status: parsed.data.status,
    });

    return NextResponse.json({ board }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/players POST', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session not found.',
    });
  }
}

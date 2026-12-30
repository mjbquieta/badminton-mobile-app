import { queueActionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  handleApiError,
  readJsonBody,
  skillTierSchema,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const suggestQueueSchema = z
  .object({
    format: z.enum(['doubles', 'singles']).optional(),
    kind: z.enum(['match', 'stack']).optional(),
    skillBandLabel: z
      .string()
      .trim()
      .min(1, 'Skill-band label is required.')
      .max(80, 'Skill-band label must be 80 characters or fewer.'),
    skillBandMin: skillTierSchema,
    skillBandMax: skillTierSchema,
  })
  .superRefine((data, ctx) => {
    if (data.skillBandMin > data.skillBandMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['skillBandMin'],
        message: `Skill-band min (${data.skillBandMin}) cannot exceed max (${data.skillBandMax}).`,
      });
    }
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

    const parsed = suggestQueueSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.suggestNextQueueItem(
      club.id,
      sessionId,
      parsed.data,
    );

    return NextResponse.json({ board }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/queue/suggest POST', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session not found.',
    });
  }
}

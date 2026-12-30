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

const addCourtSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Court name is required.')
      .max(60, 'Court name must be 60 characters or fewer.'),
    format: z.enum(['doubles', 'singles']).optional(),
    skillBandMin: skillTierSchema.nullable().optional(),
    skillBandMax: skillTierSchema.nullable().optional(),
  })
  .superRefine((court, ctx) => {
    const min = court.skillBandMin ?? null;
    const max = court.skillBandMax ?? null;
    if ((min === null) !== (max === null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['skillBandMin'],
        message: 'Skill-band pin must specify both min and max tiers, or neither.',
      });
      return;
    }
    if (min !== null && max !== null && min > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['skillBandMin'],
        message: `Skill-band min (${min}) cannot exceed max (${max}).`,
      });
    }
  });

const updateCourtSchema = z
  .object({
    courtId: z.string().trim().min(1, 'Court ID is required.'),
    name: z
      .string()
      .trim()
      .min(1, 'Court name cannot be empty.')
      .max(60, 'Court name must be 60 characters or fewer.')
      .optional(),
    format: z.enum(['doubles', 'singles']).optional(),
    skillBandMin: skillTierSchema.nullable().optional(),
    skillBandMax: skillTierSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .superRefine((court, ctx) => {
    if (
      court.skillBandMin !== undefined &&
      court.skillBandMax !== undefined
    ) {
      const min = court.skillBandMin;
      const max = court.skillBandMax;
      if ((min === null) !== (max === null)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['skillBandMin'],
          message: 'Skill-band pin must specify both min and max tiers, or neither.',
        });
        return;
      }
      if (min !== null && max !== null && min > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['skillBandMin'],
          message: `Skill-band min (${min}) cannot exceed max (${max}).`,
        });
      }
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

    const parsed = addCourtSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.addSessionCourt(club.id, sessionId, {
      name: parsed.data.name,
      format: parsed.data.format,
      skillBandMin: parsed.data.skillBandMin ?? null,
      skillBandMax: parsed.data.skillBandMax ?? null,
    });

    return NextResponse.json({ board }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/courts POST', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session not found.',
    });
  }
}

export async function PATCH(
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

    const parsed = updateCourtSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const { courtId, ...patch } = parsed.data;
    const board = await queueActionsRepo.updateSessionCourt(
      club.id,
      sessionId,
      courtId,
      patch,
    );

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/courts PATCH', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session or court not found.',
    });
  }
}

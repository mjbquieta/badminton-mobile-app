import { getSportDefinition } from '@matchly/core';
import { sessionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  handleApiError,
  readJsonBody,
  skillTierSchema,
  sportIdSchema,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const courtInputSchema = z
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

const initialPlayerInputSchema = z.object({
  playerId: z.string().trim().min(1, 'Player ID is required.'),
  status: z.enum(['active', 'away']).default('active'),
  level: skillTierSchema.optional(),
});

const createSessionSchema = z.object({
  sportId: sportIdSchema,
  name: z
    .string()
    .trim()
    .min(1, 'Session name is required.')
    .max(120, 'Session name must be 120 characters or fewer.')
    .optional(),
  queueMode: z.enum(['skill-band', 'paddle-stack']).optional(),
  courts: z
    .array(courtInputSchema)
    .min(1, 'At least one court is required to start a session.')
    .max(20, 'Maximum 20 courts per session.'),
  initialPlayers: z.array(initialPlayerInputSchema).default([]),
});

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const sessions = await sessionsRepo.listClubSessions(club.id);
    return NextResponse.json({ sessions }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/sessions GET');
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = createSessionSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const sportDef = getSportDefinition(parsed.data.sportId);
    const queueMode = parsed.data.queueMode ?? sportDef.defaultQueueMode;
    if (!sportDef.supportedQueueModes.includes(queueMode)) {
      return NextResponse.json(
        {
          error: `Queue mode "${queueMode}" is not supported for ${sportDef.name}.`,
        },
        { status: 400 },
      );
    }
    const sessionName = parsed.data.name ?? `${sportDef.name} Session`;

    const board = await sessionsRepo.createSessionWithCourts(club.id, {
      sportId: sportDef.id,
      name: sessionName,
      queueMode,
      courts: parsed.data.courts.map((court) => ({
        name: court.name,
        format: court.format ?? sportDef.defaultFormat,
        skillBandMin: court.skillBandMin ?? null,
        skillBandMax: court.skillBandMax ?? null,
      })),
      initialPlayers: parsed.data.initialPlayers,
    });

    return NextResponse.json(
      { session: board.session, board },
      { status: 201 },
    );
  } catch (error) {
    return handleApiError(error, 'api/sessions POST');
  }
}

import { getSportDefinition, UnknownSportError } from '@matchly/core';
import {
  clubsRepo,
  ConflictError,
  QueueValidationError,
} from '@matchly/db';
import type { SportId } from '@matchly/types';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  requireAuthenticatedUser,
  UnauthorizedError,
} from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const DUPLICATE_CLUB_NAME_MESSAGE = 'Club name is already taken.';

function isRegisteredSportId(value: string): value is SportId {
  try {
    getSportDefinition(value as SportId);
    return true;
  } catch (error) {
    if (error instanceof UnknownSportError) {
      return false;
    }
    throw error;
  }
}

const clubNameSchema = z
  .string()
  .trim()
  .min(1, 'Club name is required.')
  .max(120, 'Club name must be 120 characters or fewer.');

const sportIdSchema = z
  .string()
  .trim()
  .min(1, 'Sport ID cannot be empty.')
  .refine(isRegisteredSportId, {
    message: 'Unsupported sport selected.',
  });

const enabledSportsSchema = z
  .array(sportIdSchema)
  .min(1, 'Select at least one sport.')
  .transform((sports) => [...new Set(sports)] as SportId[]);

const levelScaleSchema = z.enum(['7-tier', '4-tier']);

const defaultCourtCountSchema = z
  .number()
  .int('Default court count must be a whole number.')
  .min(1, 'Default court count must be at least 1.')
  .max(20, 'Default court count cannot exceed 20.');

const createClubSchema = z.object({
  name: clubNameSchema,
  enabledSports: enabledSportsSchema,
  levelScale: levelScaleSchema.default('7-tier'),
  defaultCourtCount: defaultCourtCountSchema.default(2),
});

const updateClubSchema = z
  .object({
    name: clubNameSchema.optional(),
    enabledSports: enabledSportsSchema.optional(),
    levelScale: levelScaleSchema.optional(),
    defaultCourtCount: defaultCourtCountSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

function isUniqueViolationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  if ((error as { code?: unknown }).code === '23505') {
    return true;
  }
  const cause = (error as { cause?: unknown }).cause;
  return Boolean(
    cause &&
      typeof cause === 'object' &&
      (cause as { code?: unknown }).code === '23505',
  );
}

function handleClubRouteError(error: unknown): NextResponse {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ConflictError) {
    return NextResponse.json(
      { error: error.message || DUPLICATE_CLUB_NAME_MESSAGE },
      { status: 409 },
    );
  }
  if (isUniqueViolationError(error)) {
    return NextResponse.json(
      { error: DUPLICATE_CLUB_NAME_MESSAGE },
      { status: 409 },
    );
  }
  if (
    error instanceof QueueValidationError ||
    error instanceof UnknownSportError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  console.error('[api/club] unexpected error', error);
  return NextResponse.json(
    { error: 'Internal server error.' },
    { status: 500 },
  );
}

function validationErrorResponse(error: z.ZodError): NextResponse {
  const firstIssue = error.issues[0];
  return NextResponse.json(
    {
      error: firstIssue?.message ?? 'Invalid club payload.',
      issues: error.flatten().fieldErrors,
    },
    { status: 400 },
  );
}

async function readJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, data: await request.json() };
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

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { userId } = await requireAuthenticatedUser(request.headers);
    const club = await clubsRepo.getClubByOwner(userId);
    return NextResponse.json({ club }, { status: 200 });
  } catch (error) {
    return handleClubRouteError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { userId } = await requireAuthenticatedUser(request.headers);
    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = createClubSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const existingClub = await clubsRepo.getClubByOwner(userId);
    if (existingClub) {
      return NextResponse.json(
        { error: 'A club already exists for this account.' },
        { status: 409 },
      );
    }

    const club = await clubsRepo.createClub({
      ownerUserId: userId,
      name: parsed.data.name,
      enabledSports: parsed.data.enabledSports,
      levelScale: parsed.data.levelScale,
      defaultCourtCount: parsed.data.defaultCourtCount,
    });

    return NextResponse.json({ club }, { status: 201 });
  } catch (error) {
    return handleClubRouteError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    const { userId } = await requireAuthenticatedUser(request.headers);
    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = updateClubSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const existingClub = await clubsRepo.getClubByOwner(userId);
    if (!existingClub) {
      return NextResponse.json({ error: 'Club not found.' }, { status: 404 });
    }

    const updated = await clubsRepo.updateClub(
      existingClub.id,
      userId,
      parsed.data,
    );
    if (!updated) {
      return NextResponse.json({ error: 'Club not found.' }, { status: 404 });
    }

    return NextResponse.json({ club: updated }, { status: 200 });
  } catch (error) {
    return handleClubRouteError(error);
  }
}

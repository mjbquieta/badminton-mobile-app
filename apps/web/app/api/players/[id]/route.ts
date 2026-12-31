import { playersRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  genderSchema,
  handleApiError,
  readJsonBody,
  sportLevelsSchema,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const updatePlayerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Player name cannot be empty.')
      .max(100, 'Player name must be 100 characters or fewer.')
      .optional(),
    gender: genderSchema.optional(),
    defaultActive: z.boolean().optional(),
    archived: z.boolean().optional(),
    sportLevels: sportLevelsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided.',
  });

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id } = await params;
    const playerId = id?.trim();
    if (!playerId) {
      return NextResponse.json(
        { error: 'Player ID is required.' },
        { status: 400 },
      );
    }

    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = updatePlayerSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const updated = await playersRepo.updatePlayer(club.id, playerId, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Player not found.' }, { status: 404 });
    }

    return NextResponse.json({ player: updated }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/players/[id] PATCH', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Player not found.',
    });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { id } = await params;
    const playerId = id?.trim();
    if (!playerId) {
      return NextResponse.json(
        { error: 'Player ID is required.' },
        { status: 400 },
      );
    }

    const archived = await playersRepo.archivePlayer(club.id, playerId);
    if (!archived) {
      return NextResponse.json({ error: 'Player not found.' }, { status: 404 });
    }

    return NextResponse.json({ player: archived }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/players/[id] DELETE', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Player not found.',
    });
  }
}

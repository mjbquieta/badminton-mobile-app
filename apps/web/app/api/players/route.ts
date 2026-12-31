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

const createPlayerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Player name is required.')
    .max(100, 'Player name must be 100 characters or fewer.'),
  gender: genderSchema,
  defaultActive: z.boolean().default(true),
  sportLevels: sportLevelsSchema.default({}),
});

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { searchParams } = new URL(request.url);
    const includeArchived = searchParams.get('includeArchived') === 'true';

    const players = await playersRepo.listClubPlayers(club.id, {
      includeArchived,
    });
    return NextResponse.json({ players }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/players GET');
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = createPlayerSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const player = await playersRepo.createPlayer(club.id, {
      name: parsed.data.name,
      gender: parsed.data.gender,
      defaultActive: parsed.data.defaultActive,
      sportLevels: parsed.data.sportLevels,
    });

    return NextResponse.json({ player }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/players POST');
  }
}

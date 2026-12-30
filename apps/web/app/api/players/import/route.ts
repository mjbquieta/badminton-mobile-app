import { playersRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  genderSchema,
  handleApiError,
  readJsonBody,
  skillTierSchema,
  sportIdSchema,
  validationErrorResponse,
} from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

const importRowSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Every row must include a player name.')
    .max(100, 'Player name must be 100 characters or fewer.'),
  gender: genderSchema,
  level: skillTierSchema,
  defaultActive: z.boolean().optional(),
});

const bulkImportSchema = z.object({
  sportId: sportIdSchema,
  rows: z
    .array(importRowSchema)
    .min(1, 'Provide at least one player row to import.')
    .max(500, 'You can import up to 500 players at a time.'),
});

export async function POST(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const body = await readJsonBody(request);
    if (!body.ok) {
      return body.response;
    }

    const parsed = bulkImportSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const players = await playersRepo.bulkImportPlayers(
      club.id,
      parsed.data.sportId,
      parsed.data.rows,
    );

    return NextResponse.json({ players }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/players/import POST');
  }
}

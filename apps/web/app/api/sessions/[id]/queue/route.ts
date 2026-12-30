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

const createQueueItemSchema = z
  .object({
    kind: z.enum(['match', 'stack']).optional(),
    format: z.enum(['doubles', 'singles']).optional(),
    skillBandLabel: z
      .string()
      .trim()
      .min(1, 'Skill-band label is required.')
      .max(80, 'Skill-band label must be 80 characters or fewer.'),
    skillBandMin: skillTierSchema,
    skillBandMax: skillTierSchema,
    teamAPlayerIds: z.array(z.string().trim().min(1)).max(2).optional(),
    teamBPlayerIds: z.array(z.string().trim().min(1)).max(2).optional(),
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

const addPaddleSchema = z.object({
  action: z.literal('add_paddle'),
  queueItemId: z.string().trim().min(1, 'Queue item ID is required.'),
  playerId: z.string().trim().min(1, 'Player ID is required.'),
});

const reorderSchema = z.object({
  orderedItemIds: z
    .array(z.string().trim().min(1))
    .min(1, 'orderedItemIds must include at least one queue item ID.'),
});

const patchQueueSchema = z.union([addPaddleSchema, reorderSchema]);

const deleteQueueSchema = z.object({
  itemId: z.string().trim().min(1, 'Queue item ID is required.').optional(),
  queueItemId: z.string().trim().min(1, 'Queue item ID is required.').optional(),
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

    const parsed = createQueueItemSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board = await queueActionsRepo.createManualQueueItem(
      club.id,
      sessionId,
      parsed.data,
    );

    return NextResponse.json({ board }, { status: 201 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/queue POST', {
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

    const parsed = patchQueueSchema.safeParse(body.data);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error);
    }

    const board =
      'action' in parsed.data
        ? await queueActionsRepo.addPaddleToStackItem(
            club.id,
            sessionId,
            parsed.data.queueItemId,
            parsed.data.playerId,
          )
        : await queueActionsRepo.reorderQueueItems(
            club.id,
            sessionId,
            parsed.data.orderedItemIds,
          );

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/queue PATCH', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session or queue item not found.',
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
    const sessionId = id?.trim();
    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID is required.' },
        { status: 400 },
      );
    }

    const url = new URL(request.url);
    let itemId =
      url.searchParams.get('itemId')?.trim() ||
      url.searchParams.get('queueItemId')?.trim() ||
      '';

    if (!itemId) {
      const raw = await request.text();
      if (raw.trim()) {
        let json: unknown;
        try {
          json = JSON.parse(raw);
        } catch {
          return NextResponse.json(
            { error: 'Invalid JSON payload.' },
            { status: 400 },
          );
        }
        const parsed = deleteQueueSchema.safeParse(json);
        if (!parsed.success) {
          return validationErrorResponse(parsed.error);
        }
        itemId = parsed.data.itemId ?? parsed.data.queueItemId ?? '';
      }
    }

    if (!itemId) {
      return NextResponse.json(
        { error: 'Queue item ID is required.' },
        { status: 400 },
      );
    }

    const board = await queueActionsRepo.removeQueueItem(
      club.id,
      sessionId,
      itemId,
    );

    return NextResponse.json({ board }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/sessions/[id]/queue DELETE', {
      invalidIdStatus: 404,
      invalidIdMessage: 'Session or queue item not found.',
    });
  }
}

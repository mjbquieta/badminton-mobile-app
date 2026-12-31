import { getSportDefinition, UnknownSportError } from '@matchly/core';
import {
  ConflictError,
  NotFoundError,
  QueueValidationError,
} from '@matchly/db';
import type { SkillTier, SportId } from '@matchly/types';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ClubOnboardingRequiredError,
  UnauthorizedError,
} from '@/lib/session-guard';

export function isRegisteredSportId(value: string): value is SportId {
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

export const sportIdSchema = z
  .string()
  .trim()
  .min(1, 'Sport ID cannot be empty.')
  .refine(isRegisteredSportId, {
    message: 'Unsupported sport selected.',
  });

export const genderSchema = z.enum(['MALE', 'FEMALE'], {
  errorMap: () => ({ message: 'Gender must be MALE or FEMALE.' }),
});

export const skillTierSchema = z
  .number({
    invalid_type_error: 'Skill level must be an integer between 1 and 7.',
  })
  .int('Skill level must be an integer between 1 and 7.')
  .min(1, 'Skill level must be between 1 and 7.')
  .max(7, 'Skill level must be between 1 and 7.')
  .transform((value) => value as SkillTier);

export const sportLevelsSchema = z
  .record(z.string(), skillTierSchema)
  .superRefine((levels, ctx) => {
    for (const sportId of Object.keys(levels)) {
      if (!isRegisteredSportId(sportId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [sportId],
          message: `Unsupported sport "${sportId}".`,
        });
      }
    }
  });

export async function readJsonBody(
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

export function validationErrorResponse(error: z.ZodError): NextResponse {
  const firstIssue = error.issues[0];
  return NextResponse.json(
    {
      error: firstIssue?.message ?? 'Invalid request payload.',
      issues: error.flatten().fieldErrors,
    },
    { status: 400 },
  );
}

function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const direct = (error as { code?: unknown }).code;
  if (typeof direct === 'string') {
    return direct;
  }
  const cause = (error as { cause?: unknown }).cause;
  if (cause && typeof cause === 'object') {
    const causeCode = (cause as { code?: unknown }).code;
    if (typeof causeCode === 'string') {
      return causeCode;
    }
  }
  return undefined;
}

export interface HandleApiErrorOptions {
  invalidIdStatus?: 400 | 404;
  invalidIdMessage?: string;
}

export function handleApiError(
  error: unknown,
  scope: string,
  options?: HandleApiErrorOptions,
): NextResponse {
  if (error instanceof UnauthorizedError) {
    return NextResponse.json({ error: error.message }, { status: 401 });
  }
  if (error instanceof ClubOnboardingRequiredError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof ConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  if (
    error instanceof QueueValidationError ||
    error instanceof UnknownSportError
  ) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (getPgErrorCode(error) === '22P02') {
    const status = options?.invalidIdStatus ?? 400;
    const message =
      options?.invalidIdMessage ??
      (status === 404 ? 'Resource not found.' : 'Invalid identifier format.');
    return NextResponse.json({ error: message }, { status });
  }

  console.error(`[${scope}] unexpected error`, error);
  return NextResponse.json(
    { error: 'Internal server error.' },
    { status: 500 },
  );
}

import { historyRepo, type MatchHistoryFilters } from '@matchly/db';
import { NextResponse } from 'next/server';
import { handleApiError, isRegisteredSportId } from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { searchParams } = new URL(request.url);

    const filters: MatchHistoryFilters = {};

    const rawSportId = searchParams.get('sportId')?.trim();
    if (rawSportId && rawSportId !== 'all') {
      if (!isRegisteredSportId(rawSportId)) {
        return NextResponse.json(
          { error: 'Unsupported sport filter.' },
          { status: 400 },
        );
      }
      filters.sportId = rawSportId;
    }

    const rawSessionId = searchParams.get('sessionId')?.trim();
    if (rawSessionId && rawSessionId !== 'all') {
      filters.sessionId = rawSessionId;
    }

    const rawLimit = searchParams.get('limit')?.trim();
    if (rawLimit) {
      const parsedLimit = Number(rawLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 500) {
        return NextResponse.json(
          { error: 'Limit must be an integer between 1 and 500.' },
          { status: 400 },
        );
      }
      filters.limit = parsedLimit;
    }

    const matches = await historyRepo.listClubMatches(club.id, filters);
    return NextResponse.json({ matches }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/history GET');
  }
}

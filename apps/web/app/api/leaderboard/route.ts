import { historyRepo, type LeaderboardFilters } from '@matchly/db';
import { NextResponse } from 'next/server';
import { handleApiError, isRegisteredSportId } from '@/lib/api-helpers';
import { requireClubContext } from '@/lib/session-guard';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const { club } = await requireClubContext(request.headers);
    const { searchParams } = new URL(request.url);

    const filters: LeaderboardFilters = {};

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

    const rawTimeframe = searchParams.get('timeframe')?.trim();
    if (rawTimeframe) {
      if (rawTimeframe !== 'all' && rawTimeframe !== '30d') {
        return NextResponse.json(
          { error: 'Timeframe must be "all" or "30d".' },
          { status: 400 },
        );
      }
      filters.timeframe = rawTimeframe;
    }

    const rawSessionId = searchParams.get('sessionId')?.trim();
    if (rawSessionId && rawSessionId !== 'all') {
      filters.sessionId = rawSessionId;
    }

    const leaderboard = await historyRepo.getSportLeaderboard(club.id, filters);
    return NextResponse.json({ leaderboard }, { status: 200 });
  } catch (error) {
    return handleApiError(error, 'api/leaderboard GET');
  }
}

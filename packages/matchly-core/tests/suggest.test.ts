import { describe, it, expect } from 'vitest';
import type { MatchRecord, SessionPlayer, SkillTier } from '@matchly/types';
import { suggestMatch } from '../src/queue/suggest';

function makePlayer(
  playerId: string,
  overrides: Partial<SessionPlayer> = {},
): SessionPlayer {
  return {
    sessionId: 'sess-1',
    playerId,
    status: 'active',
    gamesPlayed: 0,
    queueGamesOffset: 0,
    wins: 0,
    waitSince: 1000,
    deferPriority: null,
    ...overrides,
  };
}

function makeMatch(
  id: string,
  teamAIds: string[],
  teamBIds: string[],
  overrides: Partial<MatchRecord> = {},
): MatchRecord {
  return {
    id,
    sessionId: 'sess-1',
    clubId: 'club-1',
    sportId: 'badminton',
    courtId: 'court-1',
    courtNameSnapshot: 'Court 1',
    format: teamAIds.length === 2 ? 'doubles' : 'singles',
    teamA: teamAIds.map((pid) => ({ id: pid, name: pid, level: 3 })),
    teamB: teamBIds.map((pid) => ({ id: pid, name: pid, level: 3 })),
    scoreA: 21,
    scoreB: 18,
    winner: 'A',
    status: 'completed',
    startedAt: 1000,
    finishedAt: 2000,
    ...overrides,
  };
}

function normalizeMatchTeams(match: {
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
}): string[] {
  const a = [...match.teamAPlayerIds].sort().join(',');
  const b = [...match.teamBPlayerIds].sort().join(',');
  return [a, b].sort();
}

describe('suggestMatch', () => {
  it('suggests balanced 2v2 doubles splits (e.g. [1, 2, 5, 6] -> [1, 6] vs [2, 5], balanceDiff === 0)', () => {
    const players = [
      makePlayer('p1', { waitSince: 100 }),
      makePlayer('p2', { waitSince: 200 }),
      makePlayer('p5', { waitSince: 300 }),
      makePlayer('p6', { waitSince: 400 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      p1: 1,
      p2: 2,
      p5: 5,
      p6: 6,
    };

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    expect(result!.balanceDiff).toBe(0);
    expect(normalizeMatchTeams(result!)).toEqual(['p1,p6', 'p2,p5']);
  });

  it('prioritizes deferPriority === "next" players and lowest effectiveGames players', () => {
    const players = [
      makePlayer('next-hi-games', {
        gamesPlayed: 5,
        waitSince: 900,
        deferPriority: 'next',
      }),
      makePlayer('low-0-a', { gamesPlayed: 0, waitSince: 100 }),
      makePlayer('low-0-b', { gamesPlayed: 0, waitSince: 200 }),
      makePlayer('offset-1', {
        gamesPlayed: 0,
        queueGamesOffset: 1,
        waitSince: 50,
      }),
      makePlayer('games-3', { gamesPlayed: 3, waitSince: 10 }),
      makePlayer('games-4', { gamesPlayed: 4, waitSince: 10 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      'next-hi-games': 3,
      'low-0-a': 3,
      'low-0-b': 3,
      'offset-1': 3,
      'games-3': 3,
      'games-4': 3,
    };

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    const selected = [...result!.teamAPlayerIds, ...result!.teamBPlayerIds].sort();
    expect(selected).toEqual(['low-0-a', 'low-0-b', 'next-hi-games', 'offset-1']);
  });

  it('always keeps deferPriority === "next" players prioritized in FIFO waitSince order when > requiredCount + 2 exist', () => {
    const players = Array.from({ length: 7 }, (_, i) =>
      makePlayer(`next-${i}`, {
        gamesPlayed: 10 - i,
        waitSince: 100 + i * 10,
        deferPriority: 'next',
      }),
    );
    const sportLevels: Record<string, SkillTier> = Object.fromEntries(
      players.map((p) => [p.playerId, 3 as SkillTier]),
    );

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    const selected = [...result!.teamAPlayerIds, ...result!.teamBPlayerIds].sort();
    expect(selected).toEqual(['next-0', 'next-1', 'next-2', 'next-3']);
  });

  it('penalizes repeating exact same teammates from recentMatches when an equally balanced alternative exists', () => {
    const players = [
      makePlayer('a1', { waitSince: 100 }),
      makePlayer('a2', { waitSince: 200 }),
      makePlayer('b1', { waitSince: 300 }),
      makePlayer('b2', { waitSince: 400 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      a1: 3,
      a2: 3,
      b1: 3,
      b2: 3,
    };
    const recentMatches = [makeMatch('m1', ['a1', 'a2'], ['b1', 'b2'])];

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches,
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    expect(result!.balanceDiff).toBe(0);
    // Must split up previous teammates (a1, a2) and (b1, b2)
    expect(normalizeMatchTeams(result!)).not.toEqual(['a1,a2', 'b1,b2']);
  });

  it('ignores cancelled matches when penalizing repeat teammates', () => {
    const players = [
      makePlayer('p1', { waitSince: 100 }),
      makePlayer('p2', { waitSince: 200 }),
      makePlayer('p3', { waitSince: 300 }),
      makePlayer('p4', { waitSince: 400 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      p1: 3,
      p2: 3,
      p3: 3,
      p4: 3,
    };
    const withoutHistory = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });
    const withCancelled = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [
        makeMatch('m-cancel', ['p1', 'p2'], ['p3', 'p4'], { status: 'cancelled' }),
      ],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(withCancelled).toEqual(withoutHistory);
  });

  it('uses candidate window of requiredCount + 2 to find a better balanced match among equal effectiveGames players', () => {
    const players = [
      makePlayer('p0', { gamesPlayed: 0, waitSince: 100 }),
      makePlayer('p1', { gamesPlayed: 0, waitSince: 200 }),
      makePlayer('p2', { gamesPlayed: 0, waitSince: 300 }),
      makePlayer('p3', { gamesPlayed: 0, waitSince: 400 }),
      makePlayer('p4', { gamesPlayed: 0, waitSince: 500 }),
      makePlayer('p5', { gamesPlayed: 0, waitSince: 600 }),
      makePlayer('p6', { gamesPlayed: 0, waitSince: 700 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      p0: 1,
      p1: 1,
      p2: 2,
      p3: 6, // p0..p3 best split is [1,6] vs [1,2] -> diff 4
      p4: 2, // inside window (index 4): [p0,p1,p2,p4] -> [1,2] vs [1,2], diff 0
      p5: 6,
      p6: 2,
    };

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    expect(result!.balanceDiff).toBe(0);
    const selected = [...result!.teamAPlayerIds, ...result!.teamBPlayerIds].sort();
    expect(selected).not.toContain('p6');
  });

  it('excludes players with undefined sport rating, outside [bandMin, bandMax], away, or busy', () => {
    const players = [
      makePlayer('missing-rating', { waitSince: 1 }),
      makePlayer('toString', { waitSince: 2 }), // prototype key guard
      makePlayer('too-low', { waitSince: 3 }),
      makePlayer('too-high', { waitSince: 4 }),
      makePlayer('away', { status: 'away', waitSince: 5 }),
      makePlayer('busy', { waitSince: 6 }),
      makePlayer('ok-1', { waitSince: 100 }),
      makePlayer('ok-2', { waitSince: 200 }),
      makePlayer('ok-3', { waitSince: 300 }),
      makePlayer('ok-4', { waitSince: 400 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      'too-low': 1,
      'too-high': 7,
      away: 4,
      busy: 4,
      'ok-1': 3,
      'ok-2': 3,
      'ok-3': 4,
      'ok-4': 4,
    };

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(['busy']),
      recentMatches: [],
      format: 'doubles',
      bandMin: 3,
      bandMax: 5,
    });

    expect(result).not.toBeNull();
    expect(result!.balanceDiff).toBe(0);
    const selected = [...result!.teamAPlayerIds, ...result!.teamBPlayerIds].sort();
    expect(selected).toEqual(['ok-1', 'ok-2', 'ok-3', 'ok-4']);
  });

  it('returns null when fewer than 4 (doubles) or 2 (singles) eligible players exist', () => {
    const threePlayers = [
      makePlayer('p1'),
      makePlayer('p2'),
      makePlayer('p3'),
      makePlayer('unrated'),
    ];
    const sportLevels: Record<string, SkillTier> = {
      p1: 3,
      p2: 3,
      p3: 3,
    };

    expect(
      suggestMatch({
        sessionPlayers: threePlayers,
        sportLevels,
        busyPlayerIds: new Set(),
        recentMatches: [],
        format: 'doubles',
        bandMin: 1,
        bandMax: 7,
      }),
    ).toBeNull();

    expect(
      suggestMatch({
        sessionPlayers: [makePlayer('p1'), makePlayer('unrated')],
        sportLevels: { p1: 3 },
        busyPlayerIds: new Set(),
        recentMatches: [],
        format: 'singles',
        bandMin: 1,
        bandMax: 7,
      }),
    ).toBeNull();
  });

  it('handles singles (2 players) cleanly and penalizes repeat opponents on ties', () => {
    const players = [
      makePlayer('s1', { waitSince: 100 }),
      makePlayer('s2', { waitSince: 200 }),
      makePlayer('s3', { waitSince: 300 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      s1: 4,
      s2: 4,
      s3: 4,
    };

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [makeMatch('m1', ['s1'], ['s2'])],
      format: 'singles',
      bandMin: 3,
      bandMax: 5,
    });

    expect(result).not.toBeNull();
    expect(result!.teamAPlayerIds).toHaveLength(1);
    expect(result!.teamBPlayerIds).toHaveLength(1);
    expect(result!.balanceDiff).toBe(0);
    expect(normalizeMatchTeams(result!)).not.toEqual(['s1', 's2']);
  });

  it('does not mutate inputs', () => {
    const players = Object.freeze([
      Object.freeze(makePlayer('p1', { waitSince: 400 })),
      Object.freeze(makePlayer('p2', { waitSince: 300 })),
      Object.freeze(makePlayer('p3', { waitSince: 200 })),
      Object.freeze(makePlayer('p4', { waitSince: 100 })),
    ]) as SessionPlayer[];
    const sportLevels = Object.freeze({ p1: 2, p2: 3, p3: 4, p4: 5 }) as Record<
      string,
      SkillTier
    >;
    const recentMatches = Object.freeze([
      Object.freeze(makeMatch('m1', ['p1', 'p2'], ['p3', 'p4'])),
    ]) as MatchRecord[];

    const result = suggestMatch({
      sessionPlayers: players,
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches,
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    expect(players.map((p) => p.playerId)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('deduplicates waitingPool entries by playerId, retaining the highest-priority row', () => {
    const duplicatePlayers = [
      makePlayer('p1', { gamesPlayed: 0, waitSince: 100 }),
      makePlayer('p1', { gamesPlayed: 4, waitSince: 900 }),
      makePlayer('p2', { gamesPlayed: 0, waitSince: 200 }),
      makePlayer('p3', { gamesPlayed: 0, waitSince: 300 }),
    ];
    const sportLevels: Record<string, SkillTier> = {
      p1: 3,
      p2: 3,
      p3: 3,
      p4: 3,
      p5: 3,
    };

    // Only 3 unique eligible players -> must return null instead of placing p1 twice
    expect(
      suggestMatch({
        sessionPlayers: duplicatePlayers,
        sportLevels,
        busyPlayerIds: new Set(),
        recentMatches: [],
        format: 'doubles',
        bandMin: 1,
        bandMax: 7,
      }),
    ).toBeNull();

    // With 5 unique players plus a duplicate low-priority p1 row, the high-priority p1 (gamesPlayed: 0)
    // is retained once (beating p5 at gamesPlayed: 2)
    const result = suggestMatch({
      sessionPlayers: [
        ...duplicatePlayers,
        makePlayer('p4', { gamesPlayed: 1, waitSince: 400 }),
        makePlayer('p5', { gamesPlayed: 2, waitSince: 500 }),
      ],
      sportLevels,
      busyPlayerIds: new Set(),
      recentMatches: [],
      format: 'doubles',
      bandMin: 1,
      bandMax: 7,
    });

    expect(result).not.toBeNull();
    const selected = [...result!.teamAPlayerIds, ...result!.teamBPlayerIds].sort();
    expect(selected).toEqual(['p1', 'p2', 'p3', 'p4']);
  });
});

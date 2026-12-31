import { describe, it, expect } from 'vitest';
import type { SessionPlayer } from '@matchly/types';
import {
  getEffectiveGames,
  sortWaitingPool,
  computeLatecomerOffset,
} from '../src/queue/fairness';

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

describe('getEffectiveGames', () => {
  it('sums gamesPlayed and queueGamesOffset', () => {
    expect(getEffectiveGames({ gamesPlayed: 2, queueGamesOffset: 3 })).toBe(5);
    expect(getEffectiveGames({ gamesPlayed: 4, queueGamesOffset: 0 })).toBe(4);
    expect(getEffectiveGames({ gamesPlayed: 0, queueGamesOffset: 0 })).toBe(0);
  });
});

describe('sortWaitingPool', () => {
  it('excludes away players and any ID in busyPlayerIds', () => {
    const players = [
      makePlayer('p-active'),
      makePlayer('p-away', { status: 'away' }),
      makePlayer('p-court'),
      makePlayer('p-queued'),
    ];
    const busyIds = new Set(['p-court', 'p-queued']);

    const sorted = sortWaitingPool(players, busyIds);
    expect(sorted.map((p) => p.playerId)).toEqual(['p-active']);
  });

  it('orders deferPriority "next" first (oldest waitSince first), then lowest effectiveGames, then oldest waitSince', () => {
    const players = [
      makePlayer('low-games-new', { gamesPlayed: 1, waitSince: 300 }),
      makePlayer('low-games-old', { gamesPlayed: 1, waitSince: 100 }),
      makePlayer('offset-high', { gamesPlayed: 0, queueGamesOffset: 3, waitSince: 50 }),
      makePlayer('games-2-old', { gamesPlayed: 2, waitSince: 100 }),
      makePlayer('next-newer-low', {
        gamesPlayed: 0,
        waitSince: 500,
        deferPriority: 'next',
      }),
      makePlayer('next-older-high', {
        gamesPlayed: 5,
        waitSince: 200,
        deferPriority: 'next',
      }),
    ];

    const sorted = sortWaitingPool(players, new Set());
    expect(sorted.map((p) => p.playerId)).toEqual([
      'next-older-high',
      'next-newer-low',
      'low-games-old',
      'low-games-new',
      'games-2-old',
      'offset-high',
    ]);
  });

  it('does not mutate input array or player objects', () => {
    const p1 = Object.freeze(makePlayer('p1', { gamesPlayed: 3, waitSince: 100 }));
    const p2 = Object.freeze(makePlayer('p2', { gamesPlayed: 1, waitSince: 200 }));
    const input = Object.freeze([p1, p2]) as SessionPlayer[];

    const sorted = sortWaitingPool(input, new Set());
    expect(sorted.map((p) => p.playerId)).toEqual(['p2', 'p1']);
    expect(input.map((p) => p.playerId)).toEqual(['p1', 'p2']);
  });
});

describe('computeLatecomerOffset', () => {
  it('returns offset to match minimum gamesPlayed among active players', () => {
    const activeWith3And4Games = [
      makePlayer('p1', { gamesPlayed: 3, queueGamesOffset: 0 }),
      makePlayer('p2', { gamesPlayed: 4, queueGamesOffset: 0 }),
    ];
    expect(computeLatecomerOffset(0, activeWith3And4Games)).toBe(3);
  });

  it('returns 0 when joining player already has more or equal games than minimum active', () => {
    const activeWith3Games = [
      makePlayer('p1', { gamesPlayed: 3 }),
      makePlayer('p2', { gamesPlayed: 5 }),
    ];
    expect(computeLatecomerOffset(4, activeWith3Games)).toBe(0);
    expect(computeLatecomerOffset(3, activeWith3Games)).toBe(0);
  });

  it('returns 0 for an empty active list or when all supplied players are away', () => {
    expect(computeLatecomerOffset(0, [])).toBe(0);
    expect(
      computeLatecomerOffset(0, [makePlayer('away-1', { status: 'away', gamesPlayed: 5 })]),
    ).toBe(0);
  });
});

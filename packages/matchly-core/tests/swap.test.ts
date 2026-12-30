import { describe, it, expect } from 'vitest';
import type { QueueItem, SessionPlayer, SkillTier } from '@matchly/types';
import { getEffectiveGames, sortWaitingPool } from '../src/queue/fairness';
import { applySwapAndDisposition } from '../src/queue/swap';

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

function makeQueueItem(
  id: string,
  overrides: Partial<QueueItem> = {},
): QueueItem {
  return {
    id,
    sessionId: 'sess-1',
    position: 1,
    kind: 'match',
    format: 'doubles',
    skillBandLabel: 'Intermediate – High Intermediate',
    skillBandMin: 3,
    skillBandMax: 4,
    teamAPlayerIds: ['jason', 'mae'],
    teamBPlayerIds: ['grace', 'laurie'],
    status: 'queued',
    createdAt: 100,
    ...overrides,
  };
}

const DEFAULT_LEVELS: Record<string, SkillTier> = {
  jason: 3,
  mae: 4,
  grace: 3,
  laurie: 4,
  niko: 3,
  sam: 4,
  alex: 3,
  priya: 1,
  kai: 6,
};

function findPlayer(players: SessionPlayer[], id: string): SessionPlayer {
  const found = players.find((p) => p.playerId === id);
  if (!found) {
    throw new Error(`Missing player ${id}`);
  }
  return found;
}

describe('applySwapAndDisposition (Laurie flow)', () => {
  it('queue_next inserts removed player into the earliest later queued stack with an open compatible slot and clears deferPriority', () => {
    const queueItems = [
      makeQueueItem('q1', { position: 1, kind: 'match' }),
      makeQueueItem('q2', {
        position: 2,
        kind: 'stack',
        skillBandLabel: 'Beginner – High Beginner',
        skillBandMin: 1,
        skillBandMax: 2,
        teamAPlayerIds: ['priya'],
        teamBPlayerIds: [],
      }),
      makeQueueItem('q3', {
        position: 3,
        kind: 'stack',
        skillBandLabel: 'High Intermediate – Advanced',
        skillBandMin: 4,
        skillBandMax: 5,
        teamAPlayerIds: ['kai', 'sam'],
        teamBPlayerIds: [],
      }),
      makeQueueItem('q4', {
        position: 4,
        kind: 'stack',
        skillBandLabel: 'Mix (All Tiers)',
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: [],
        teamBPlayerIds: [],
      }),
    ];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie', { deferPriority: 'next', waitSince: 1200 }),
      makePlayer('niko', { deferPriority: 'next', waitSince: 1100 }),
      makePlayer('priya'),
      makePlayer('kai'),
      makePlayer('sam'),
    ];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_next',
      now: 5000,
    });

    expect(result.placedIntoQueueItemId).toBe('q3');
    expect(result.queueItems.find((q) => q.id === 'q1')?.teamBPlayerIds).toEqual([
      'grace',
      'niko',
    ]);
    expect(result.queueItems.find((q) => q.id === 'q2')?.teamBPlayerIds).toEqual([]);
    expect(result.queueItems.find((q) => q.id === 'q3')?.teamBPlayerIds).toEqual([
      'laurie',
    ]);
    expect(result.queueItems.find((q) => q.id === 'q4')?.teamAPlayerIds).toEqual([]);
    expect(findPlayer(result.sessionPlayers, 'laurie').deferPriority).toBeNull();
    expect(findPlayer(result.sessionPlayers, 'niko').deferPriority).toBeNull();
  });

  it('queue_next skips full stacks, earlier stacks, and non-queued stacks, setting deferPriority = "next" when none match', () => {
    const queueItems = [
      makeQueueItem('q0', {
        position: 0,
        kind: 'stack',
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: ['alex'],
        teamBPlayerIds: [],
      }),
      makeQueueItem('q1', { position: 1, kind: 'match' }),
      makeQueueItem('q2', {
        position: 2,
        kind: 'stack',
        format: 'singles',
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: ['sam'],
        teamBPlayerIds: ['kai'],
      }),
      makeQueueItem('q3', {
        position: 3,
        kind: 'stack',
        status: 'cancelled',
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: [],
        teamBPlayerIds: [],
      }),
    ];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie'),
      makePlayer('niko'),
      makePlayer('alex'),
      makePlayer('sam'),
      makePlayer('kai'),
    ];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_next',
      now: 5000,
    });

    expect(result.placedIntoQueueItemId).toBeUndefined();
    expect(result).not.toHaveProperty('placedIntoQueueItemId');
    expect(findPlayer(result.sessionPlayers, 'laurie').deferPriority).toBe('next');
    expect(result.queueItems.find((q) => q.id === 'q1')?.teamBPlayerIds).toEqual([
      'grace',
      'niko',
    ]);
  });

  it('queue_last places removed player behind active waiting players in her band with zero starvation', () => {
    const queueItems = [
      makeQueueItem('q1', {
        position: 1,
        kind: 'match',
        skillBandMin: 3,
        skillBandMax: 4,
      }),
    ];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie', { gamesPlayed: 1, queueGamesOffset: 0, waitSince: 1000, deferPriority: 'next' }),
      makePlayer('niko', { gamesPlayed: 1, waitSince: 1100 }),
      // Active waiting players in Laurie's band (3-4)
      makePlayer('sam', { gamesPlayed: 2, queueGamesOffset: 0, waitSince: 1500 }),
      makePlayer('alex', { gamesPlayed: 1, queueGamesOffset: 2, waitSince: 1600 }), // effective = 3
      // Active waiting player outside band with higher effective games (should be ignored)
      makePlayer('kai', { gamesPlayed: 6, queueGamesOffset: 0, waitSince: 1700 }),
      // Away player inside band with higher effective games (should be ignored)
      makePlayer('priya', { status: 'away', gamesPlayed: 9, waitSince: 1800 }),
    ];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: {
        ...DEFAULT_LEVELS,
        priya: 4,
      },
      busyOnCourtIds: new Set(['on-court-id']),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_last',
      now: 5000,
    });

    const laurieAfter = findPlayer(result.sessionPlayers, 'laurie');
    expect(laurieAfter.deferPriority).toBeNull();
    expect(laurieAfter.waitSince).toBe(5000);
    // Max effective games in band (3-4) among active waiting is alex (1 + 2 = 3), so offset = 3 - 1 = 2
    expect(laurieAfter.queueGamesOffset).toBe(2);
    expect(getEffectiveGames(laurieAfter)).toBe(3);

    // Waiting pool order places Laurie strictly behind sam and alex
    const busyNow = new Set(['jason', 'mae', 'grace', 'niko', 'on-court-id']);
    const waitingBefore = sortWaitingPool(
      result.sessionPlayers.filter((p) => p.playerId !== 'kai'),
      busyNow,
    );
    expect(waitingBefore.map((p) => p.playerId)).toEqual(['sam', 'alex', 'laurie']);

    // Once sam and alex each finish a game, Laurie naturally rises ahead of them (zero starvation)
    const afterGamesFinish = result.sessionPlayers
      .filter((p) => p.playerId !== 'kai')
      .map((p) => {
        if (p.playerId === 'sam' || p.playerId === 'alex') {
          return { ...p, gamesPlayed: p.gamesPlayed + 1, waitSince: 6000 };
        }
        return p;
      });
    const waitingAfter = sortWaitingPool(afterGamesFinish, busyNow);
    expect(waitingAfter.map((p) => p.playerId)).toEqual(['laurie', 'sam', 'alex']);
  });

  it('queue_last falls back to all active waiting players when none share her band and never uses negative offsets', () => {
    const queueItems = [
      makeQueueItem('q1', {
        position: 1,
        kind: 'match',
        skillBandMin: 3,
        skillBandMax: 4,
      }),
    ];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie', { gamesPlayed: 1, queueGamesOffset: 0 }),
      makePlayer('niko'),
      makePlayer('kai', { gamesPlayed: 4, queueGamesOffset: 0 }), // outside band 3-4
    ];

    const fallbackResult = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_last',
      now: 3000,
    });
    expect(findPlayer(fallbackResult.sessionPlayers, 'laurie').queueGamesOffset).toBe(3);

    const aheadResult = applySwapAndDisposition({
      queueItems,
      sessionPlayers: sessionPlayers.map((p) =>
        p.playerId === 'laurie' ? { ...p, gamesPlayed: 7 } : p,
      ),
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_last',
      now: 3000,
    });
    expect(findPlayer(aheadResult.sessionPlayers, 'laurie').queueGamesOffset).toBe(0);
  });

  it('queue_last preserves existing latecomer offset when no other active players are waiting', () => {
    const queueItems = [makeQueueItem('q1')];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie', { gamesPlayed: 0, queueGamesOffset: 3, waitSince: 1000 }),
      makePlayer('niko'),
    ];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'queue_last',
      now: 4000,
    });

    const laurieAfter = findPlayer(result.sessionPlayers, 'laurie');
    expect(laurieAfter.queueGamesOffset).toBe(3);
    expect(laurieAfter.waitSince).toBe(4000);
    expect(laurieAfter.deferPriority).toBeNull();
  });

  it('pause_away sets removed player status to away and clears deferPriority', () => {
    const queueItems = [makeQueueItem('q1')];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie', { status: 'active', deferPriority: 'next' }),
      makePlayer('niko'),
    ];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'pause_away',
      now: 5000,
    });

    const laurieAfter = findPlayer(result.sessionPlayers, 'laurie');
    expect(laurieAfter.status).toBe('away');
    expect(laurieAfter.deferPriority).toBeNull();
    expect(result.placedIntoQueueItemId).toBeUndefined();
  });

  it('rejects swapping in a player who is away, on court, or already in another queued item', () => {
    const queueItems = [
      makeQueueItem('q1', { position: 1 }),
      makeQueueItem('q2', {
        position: 2,
        teamAPlayerIds: ['alex', 'sam'],
        teamBPlayerIds: [],
      }),
    ];
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie'),
      makePlayer('niko', { status: 'away' }),
      makePlayer('kai'),
      makePlayer('alex'),
      makePlayer('sam'),
    ];

    // Away
    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'niko',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/away/i);

    // On court
    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(['kai']),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'kai',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/court/i);

    // Already in another queued item
    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'alex',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/queue/i);

    // Already in the same queued item
    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'jason',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/queue/i);

    // Self-replacement, missing target item, non-queued target, missing players
    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'laurie',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/themselves/i);

    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'missing-q',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'kai',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/not found/i);

    expect(() =>
      applySwapAndDisposition({
        queueItems: [makeQueueItem('q-promoted', { status: 'promoted' })],
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q-promoted',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'kai',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/status/i);

    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'kai',
        replacementPlayerId: 'alex',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/not in queue item/i);

    expect(() =>
      applySwapAndDisposition({
        queueItems,
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q1',
        removedPlayerId: 'laurie',
        replacementPlayerId: 'unknown-player',
        disposition: 'queue_next',
        now: 5000,
      }),
    ).toThrow(/not in the session/i);
  });

  it('rejects leaving a slot open on a match item but permits it on a stack item', () => {
    const matchItem = makeQueueItem('q-match', { kind: 'match' });
    const stackItem = makeQueueItem('q-stack', { kind: 'stack' });
    const sessionPlayers = [
      makePlayer('jason'),
      makePlayer('mae'),
      makePlayer('grace'),
      makePlayer('laurie'),
    ];

    expect(() =>
      applySwapAndDisposition({
        queueItems: [matchItem],
        sessionPlayers,
        sportLevels: DEFAULT_LEVELS,
        busyOnCourtIds: new Set(),
        targetQueueItemId: 'q-match',
        removedPlayerId: 'laurie',
        replacementPlayerId: null,
        disposition: 'pause_away',
        now: 5000,
      }),
    ).toThrow(/stack/i);

    const stackResult = applySwapAndDisposition({
      queueItems: [stackItem],
      sessionPlayers,
      sportLevels: DEFAULT_LEVELS,
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q-stack',
      removedPlayerId: 'laurie',
      replacementPlayerId: null,
      disposition: 'pause_away',
      now: 5000,
    });
    expect(stackResult.queueItems[0]?.teamBPlayerIds).toEqual(['grace']);
    expect(findPlayer(stackResult.sessionPlayers, 'laurie').status).toBe('away');
  });

  it('does not mutate frozen input arrays or objects', () => {
    const q1 = Object.freeze({
      ...makeQueueItem('q1', { kind: 'stack' }),
      teamAPlayerIds: Object.freeze(['jason', 'mae']) as unknown as string[],
      teamBPlayerIds: Object.freeze(['grace', 'laurie']) as unknown as string[],
    });
    const queueItems = Object.freeze([q1]) as unknown as QueueItem[];
    const sessionPlayers = Object.freeze([
      Object.freeze(makePlayer('jason')),
      Object.freeze(makePlayer('mae')),
      Object.freeze(makePlayer('grace')),
      Object.freeze(makePlayer('laurie')),
      Object.freeze(makePlayer('niko')),
    ]) as unknown as SessionPlayer[];

    const result = applySwapAndDisposition({
      queueItems,
      sessionPlayers,
      sportLevels: Object.freeze({ ...DEFAULT_LEVELS }),
      busyOnCourtIds: new Set(),
      targetQueueItemId: 'q1',
      removedPlayerId: 'laurie',
      replacementPlayerId: 'niko',
      disposition: 'pause_away',
      now: 5000,
    });

    expect(result.queueItems[0]?.teamBPlayerIds).toEqual(['grace', 'niko']);
    expect(q1.teamBPlayerIds).toEqual(['grace', 'laurie']);
  });
});

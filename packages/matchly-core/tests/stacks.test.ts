import { describe, it, expect } from 'vitest';
import type { QueueItem, SessionCourt, SkillTier } from '@matchly/types';
import {
  StackValidationError,
  getRequiredPlayerCount,
  isStackReady,
  addPaddleToStack,
  splitStackIntoTeams,
  findNextCompatibleQueueItem,
} from '../src/queue/stacks';

function makeQueueItem(
  id: string,
  overrides: Partial<QueueItem> = {},
): QueueItem {
  return {
    id,
    sessionId: 'sess-1',
    position: 0,
    kind: 'stack',
    format: 'doubles',
    skillBandLabel: 'Intermediate – High Intermediate',
    skillBandMin: 3,
    skillBandMax: 4,
    teamAPlayerIds: [],
    teamBPlayerIds: [],
    status: 'queued',
    createdAt: 1000,
    ...overrides,
  };
}

function makeCourt(overrides: Partial<SessionCourt> = {}): SessionCourt {
  return {
    id: 'court-1',
    sessionId: 'sess-1',
    name: 'Court 1',
    format: 'doubles',
    skillBandMin: null,
    skillBandMax: null,
    activeMatchId: null,
    sortOrder: 0,
    ...overrides,
  };
}

describe('getRequiredPlayerCount', () => {
  it('returns 4 for doubles and 2 for singles', () => {
    expect(getRequiredPlayerCount('doubles')).toBe(4);
    expect(getRequiredPlayerCount('singles')).toBe(2);
  });
});

describe('isStackReady', () => {
  it('returns false for 3/4 doubles slots and true for 4/4', () => {
    expect(
      isStackReady({
        format: 'doubles',
        teamAPlayerIds: [],
        teamBPlayerIds: [],
      }),
    ).toBe(false);
    expect(
      isStackReady({
        format: 'doubles',
        teamAPlayerIds: ['p1', 'p2'],
        teamBPlayerIds: ['p3'],
      }),
    ).toBe(false);
    expect(
      isStackReady({
        format: 'doubles',
        teamAPlayerIds: ['p1', 'p2'],
        teamBPlayerIds: ['p3', 'p4'],
      }),
    ).toBe(true);
    expect(
      isStackReady({
        format: 'doubles',
        teamAPlayerIds: ['p1', 'p2', 'p3', 'p4'],
        teamBPlayerIds: [],
      }),
    ).toBe(true);
  });

  it('returns false for 1/2 singles slots and true for 2/2', () => {
    expect(
      isStackReady({
        format: 'singles',
        teamAPlayerIds: ['p1'],
        teamBPlayerIds: [],
      }),
    ).toBe(false);
    expect(
      isStackReady({
        format: 'singles',
        teamAPlayerIds: ['p1'],
        teamBPlayerIds: ['p2'],
      }),
    ).toBe(true);
  });

  it('returns false for duplicate or overfilled stacks', () => {
    expect(
      isStackReady({
        format: 'doubles',
        teamAPlayerIds: ['p1', 'p1'],
        teamBPlayerIds: ['p2', 'p3'],
      }),
    ).toBe(false);
    expect(
      isStackReady({
        format: 'singles',
        teamAPlayerIds: ['p1', 'p2'],
        teamBPlayerIds: ['p3'],
      }),
    ).toBe(false);
  });
});

describe('addPaddleToStack', () => {
  it('adds paddles immutably into open slots until ready', () => {
    const empty = Object.freeze(
      makeQueueItem('q1', {
        teamAPlayerIds: Object.freeze([]) as string[],
        teamBPlayerIds: Object.freeze([]) as string[],
      }),
    ) as QueueItem;

    const s1 = addPaddleToStack(empty, 'p1', new Set());
    const s2 = addPaddleToStack(s1, 'p2', new Set());
    const s3 = addPaddleToStack(s2, 'p3', new Set());
    const s4 = addPaddleToStack(s3, 'p4', new Set());

    expect(empty.teamAPlayerIds).toEqual([]);
    expect(empty.teamBPlayerIds).toEqual([]);
    expect(isStackReady(s3)).toBe(false);
    expect(isStackReady(s4)).toBe(true);
    expect([...s4.teamAPlayerIds, ...s4.teamBPlayerIds].sort()).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
    ]);
  });

  it('rejects duplicate players already in the stack', () => {
    const stack = makeQueueItem('q1', {
      teamAPlayerIds: ['p1'],
      teamBPlayerIds: ['p2'],
    });
    expect(() => addPaddleToStack(stack, 'p1', new Set())).toThrow(
      StackValidationError,
    );
  });

  it('rejects busy players', () => {
    const stack = makeQueueItem('q1', { teamAPlayerIds: ['p1'] });
    expect(() => addPaddleToStack(stack, 'p2', new Set(['p2']))).toThrow(
      StackValidationError,
    );
  });

  it('rejects adding to a full stack (doubles and singles)', () => {
    const fullDoubles = makeQueueItem('q1', {
      format: 'doubles',
      teamAPlayerIds: ['p1', 'p2'],
      teamBPlayerIds: ['p3', 'p4'],
    });
    expect(() => addPaddleToStack(fullDoubles, 'p5', new Set())).toThrow(
      StackValidationError,
    );

    const fullSingles = makeQueueItem('q2', {
      format: 'singles',
      teamAPlayerIds: ['p1'],
      teamBPlayerIds: ['p2'],
    });
    expect(() => addPaddleToStack(fullSingles, 'p3', new Set())).toThrow(
      StackValidationError,
    );
  });

  it('rejects non-queued or non-stack items', () => {
    expect(() =>
      addPaddleToStack(makeQueueItem('q1', { status: 'promoted' }), 'p1', new Set()),
    ).toThrow(StackValidationError);
    expect(() =>
      addPaddleToStack(makeQueueItem('q2', { kind: 'match' }), 'p1', new Set()),
    ).toThrow(StackValidationError);
  });
});

describe('splitStackIntoTeams', () => {
  it('balances 4 stacked paddles into Team A vs Team B by sport level', () => {
    const ids = Object.freeze(['p1', 'p2', 'p5', 'p6']) as string[];
    const levels: Record<string, SkillTier> = {
      p1: 1,
      p2: 2,
      p5: 5,
      p6: 6,
    };

    const split = splitStackIntoTeams(ids, levels, 'doubles');
    const normalized = [
      [...split.teamAPlayerIds].sort().join(','),
      [...split.teamBPlayerIds].sort().join(','),
    ].sort();

    expect(normalized).toEqual(['p1,p6', 'p2,p5']);
    expect(ids).toEqual(['p1', 'p2', 'p5', 'p6']);
  });

  it('splits singles stacks into 1v1', () => {
    const split = splitStackIntoTeams(['p1', 'p2'], { p1: 2, p2: 5 }, 'singles');
    expect(split).toEqual({
      teamAPlayerIds: ['p1'],
      teamBPlayerIds: ['p2'],
    });
  });

  it('falls back safely without crashing when any player lacks a sport rating', () => {
    const split = splitStackIntoTeams(
      ['p1', 'p2', 'p3', 'p4'],
      { p1: 1, p2: 6, p3: 5 },
      'doubles',
    );
    expect([...split.teamAPlayerIds, ...split.teamBPlayerIds].sort()).toEqual([
      'p1',
      'p2',
      'p3',
      'p4',
    ]);
  });

  it('rejects wrong player count or duplicate player IDs', () => {
    expect(() =>
      splitStackIntoTeams(['p1', 'p2', 'p3'], { p1: 3, p2: 3, p3: 3 }, 'doubles'),
    ).toThrow(StackValidationError);
    expect(() =>
      splitStackIntoTeams(
        ['p1', 'p1', 'p2', 'p3'],
        { p1: 3, p2: 3, p3: 3 },
        'doubles',
      ),
    ).toThrow(StackValidationError);
  });
});

describe('findNextCompatibleQueueItem', () => {
  it('respects court skillBandMin/skillBandMax pinning and skips incomplete stacks and non-queued items', () => {
    const items = Object.freeze([
      makeQueueItem('promoted', {
        position: 0,
        status: 'promoted',
        skillBandMin: 3,
        skillBandMax: 4,
        teamAPlayerIds: ['a', 'b'],
        teamBPlayerIds: ['c', 'd'],
      }),
      makeQueueItem('incomplete-pin', {
        position: 1,
        skillBandMin: 3,
        skillBandMax: 4,
        teamAPlayerIds: ['e', 'f'],
        teamBPlayerIds: ['g'],
      }),
      makeQueueItem('wrong-band', {
        position: 2,
        skillBandMin: 1,
        skillBandMax: 2,
        teamAPlayerIds: ['h', 'i'],
        teamBPlayerIds: ['j', 'k'],
      }),
      makeQueueItem('too-wide-mix', {
        position: 3,
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: ['l', 'm'],
        teamBPlayerIds: ['n', 'o'],
      }),
      makeQueueItem('wrong-format', {
        position: 4,
        format: 'singles',
        skillBandMin: 3,
        skillBandMax: 4,
        teamAPlayerIds: ['p'],
        teamBPlayerIds: ['q'],
      }),
      makeQueueItem('match-pin', {
        position: 6,
        kind: 'match',
        skillBandMin: 3,
        skillBandMax: 4,
        teamAPlayerIds: ['r', 's'],
        teamBPlayerIds: ['t', 'u'],
      }),
      makeQueueItem('earlier-narrow-pin', {
        position: 5,
        kind: 'match',
        skillBandMin: 3,
        skillBandMax: 3,
        teamAPlayerIds: ['v', 'w'],
        teamBPlayerIds: ['x', 'y'],
      }),
    ]) as QueueItem[];

    const pinnedCourt = makeCourt({
      format: 'doubles',
      skillBandMin: 3,
      skillBandMax: 4,
    });

    const found = findNextCompatibleQueueItem(items, pinnedCourt);
    expect(found?.id).toBe('earlier-narrow-pin');
    expect(items[0].id).toBe('promoted');
  });

  it('matches any ready queued item matching court format when court is unpinned (null)', () => {
    const items = [
      makeQueueItem('incomplete', {
        position: 0,
        teamAPlayerIds: ['a', 'b'],
        teamBPlayerIds: ['c'],
      }),
      makeQueueItem('ready-later', {
        position: 5,
        skillBandMin: 5,
        skillBandMax: 6,
        teamAPlayerIds: ['d', 'e'],
        teamBPlayerIds: ['f', 'g'],
      }),
      makeQueueItem('ready-earlier', {
        position: 2,
        skillBandMin: 1,
        skillBandMax: 7,
        teamAPlayerIds: ['h', 'i'],
        teamBPlayerIds: ['j', 'k'],
      }),
    ];

    const unpinnedCourt = makeCourt({
      format: 'doubles',
      skillBandMin: null,
      skillBandMax: null,
    });

    expect(findNextCompatibleQueueItem(items, unpinnedCourt)?.id).toBe(
      'ready-earlier',
    );
  });

  it('returns null when no compatible ready queued item exists', () => {
    const items = [
      makeQueueItem('cancelled', {
        position: 0,
        status: 'cancelled',
        teamAPlayerIds: ['a', 'b'],
        teamBPlayerIds: ['c', 'd'],
      }),
      makeQueueItem('incomplete', {
        position: 1,
        teamAPlayerIds: ['e'],
        teamBPlayerIds: [],
      }),
    ];

    expect(findNextCompatibleQueueItem(items, makeCourt())).toBeNull();
  });
});

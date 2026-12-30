import type { SessionPlayer } from '@matchly/types';
import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import * as clientModule from '../src/client';
import {
  SESSION_UPDATE_CHANNEL,
  notifySessionUpdate,
  subscribeToSessionUpdates,
} from '../src/realtime/notify';
import { playersRepo } from '../src/repositories/players';
import {
  assertPlayersAvailableForQueue,
  queueActionsRepo,
} from '../src/repositories/queue-actions';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  QueueValidationError,
  generateShareCode,
} from '../src/repositories/sessions';

const sessionPlayersFixture: SessionPlayer[] = [
  {
    sessionId: 's-1',
    playerId: 'p-active-1',
    status: 'active',
    gamesPlayed: 1,
    queueGamesOffset: 0,
    wins: 0,
    waitSince: 1000,
    deferPriority: null,
  },
  {
    sessionId: 's-1',
    playerId: 'p-active-2',
    status: 'active',
    gamesPlayed: 1,
    queueGamesOffset: 0,
    wins: 1,
    waitSince: 2000,
    deferPriority: null,
  },
  {
    sessionId: 's-1',
    playerId: 'p-away',
    status: 'away',
    gamesPlayed: 0,
    queueGamesOffset: 0,
    wins: 0,
    waitSince: 500,
    deferPriority: null,
  },
  {
    sessionId: 's-1',
    playerId: 'p-on-court',
    status: 'active',
    gamesPlayed: 2,
    queueGamesOffset: 0,
    wins: 1,
    waitSince: 3000,
    deferPriority: null,
  },
  {
    sessionId: 's-1',
    playerId: 'p-queued',
    status: 'active',
    gamesPlayed: 2,
    queueGamesOffset: 0,
    wins: 1,
    waitSince: 4000,
    deferPriority: null,
  },
];

describe('assertPlayersAvailableForQueue', () => {
  const busyIds = new Set(['p-on-court', 'p-queued']);

  it('allows distinct active players not on court or already queued', () => {
    expect(() =>
      assertPlayersAvailableForQueue(
        ['p-active-1', 'p-active-2'],
        sessionPlayersFixture,
        busyIds,
      ),
    ).not.toThrow();
  });

  it('rejects away players', () => {
    expect(() =>
      assertPlayersAvailableForQueue(['p-active-1', 'p-away'], sessionPlayersFixture, busyIds),
    ).toThrow(QueueValidationError);
  });

  it('rejects on-court players', () => {
    expect(() =>
      assertPlayersAvailableForQueue(
        ['p-active-1', 'p-on-court'],
        sessionPlayersFixture,
        busyIds,
      ),
    ).toThrow(QueueValidationError);
  });

  it('rejects players already queued in another active item', () => {
    expect(() =>
      assertPlayersAvailableForQueue(['p-active-1', 'p-queued'], sessionPlayersFixture, busyIds),
    ).toThrow(QueueValidationError);
  });

  it('rejects players missing from sessionPlayers and duplicate playerIds', () => {
    expect(() =>
      assertPlayersAvailableForQueue(['p-unknown'], sessionPlayersFixture, busyIds),
    ).toThrow(QueueValidationError);
    expect(() =>
      assertPlayersAvailableForQueue(
        ['p-active-1', 'p-active-1'],
        sessionPlayersFixture,
        busyIds,
      ),
    ).toThrow(QueueValidationError);
  });
});

describe('generateShareCode', () => {
  it('produces 6 uppercase unambiguous alphanumeric characters excluding 0/O/1/I', () => {
    const allowedPattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
    const samples = new Set<string>();

    for (let i = 0; i < 200; i += 1) {
      const code = generateShareCode();
      expect(code).toMatch(allowedPattern);
      expect(code).not.toMatch(/[0O1I]/);
      samples.add(code);
    }

    expect(samples.size).toBeGreaterThan(190);
  });
});

describe('realtime notify helpers', () => {
  it('executes parameterized pg_notify on session_update channel', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    await notifySessionUpdate({ execute }, 'K7P2MX');

    expect(execute).toHaveBeenCalledTimes(1);
    const compiled = new PgDialect().sqlToQuery(execute.mock.calls[0][0]);
    expect(compiled.sql.toLowerCase()).toContain('pg_notify');
    expect(compiled.params).toEqual([SESSION_UPDATE_CHANNEL, 'K7P2MX']);
  });

  it('filters LISTEN notifications by shareCode and unlistens idempotently', async () => {
    let listenerCb: ((payload: string) => void) | undefined;
    const unlisten = vi.fn().mockResolvedValue(undefined);
    const listen = vi.fn().mockImplementation(async (_channel: string, cb: (v: string) => void) => {
      listenerCb = cb;
      return { unlisten };
    });
    const spy = vi.spyOn(clientModule, 'getSqlClient').mockReturnValue({
      listen,
    } as unknown as ReturnType<typeof clientModule.getSqlClient>);

    try {
      const onEvent = vi.fn();
      const unsubscribe = await subscribeToSessionUpdates('K7P2MX', onEvent);

      expect(listen).toHaveBeenCalledWith(SESSION_UPDATE_CHANNEL, expect.any(Function));
      listenerCb?.('OTHER1');
      expect(onEvent).not.toHaveBeenCalled();

      listenerCb?.('K7P2MX');
      expect(onEvent).toHaveBeenCalledTimes(1);

      await unsubscribe();
      await unsubscribe();
      expect(unlisten).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('typed repository errors', () => {
  it('exposes consistent HTTP status codes', () => {
    expect(new NotFoundError('missing').statusCode).toBe(404);
    expect(new ForbiddenError('denied').statusCode).toBe(403);
    expect(new ConflictError('taken', '23505').statusCode).toBe(409);
    expect(new ConflictError('taken', '23505').code).toBe('23505');
    expect(new QueueValidationError('bad').statusCode).toBe(400);
  });
});

describe('runtime boundary validation', () => {
  it('rejects invalid status in toggleSessionPlayerStatus with QueueValidationError before hitting DB', async () => {
    await expect(
      queueActionsRepo.toggleSessionPlayerStatus(
        'club-1',
        'session-1',
        'player-1',
        'paused' as 'away',
      ),
    ).rejects.toThrow(QueueValidationError);
  });

  it('rejects invalid disposition in swapQueuePlayerWithDisposition with QueueValidationError before hitting DB', async () => {
    await expect(
      queueActionsRepo.swapQueuePlayerWithDisposition('club-1', 'session-1', {
        targetQueueItemId: 'q-1',
        removedPlayerId: 'p-1',
        replacementPlayerId: 'p-2',
        disposition: 'drop_player' as 'pause_away',
      }),
    ).rejects.toThrow(QueueValidationError);
  });

  it('rejects unregistered sportId keys in playersRepo sportLevels with QueueValidationError', async () => {
    await expect(
      playersRepo.createPlayer('club-1', {
        name: 'Alex',
        gender: 'MALE',
        sportLevels: { badmnton: 4 },
      }),
    ).rejects.toThrow(QueueValidationError);

    await expect(
      playersRepo.updatePlayer('club-1', 'player-1', {
        sportLevels: { squash_unknown: 3 },
      }),
    ).rejects.toThrow(QueueValidationError);
  });
});

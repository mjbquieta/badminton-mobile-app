import type { LiveDisplayProjection } from '@matchly/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetPublicLiveProjection = vi.fn();
const mockUnlisten = vi.fn<() => Promise<void>>(async () => undefined);
let activeNotifyHandler: ((payload: string) => void) | null = null;
const mockListen = vi.fn<
  (
    channel: string,
    onNotify: (payload: string) => void,
    onListen?: () => void,
  ) => Promise<{ unlisten: () => Promise<void> }>
>(async (_channel, onNotify, _onListen) => {
  activeNotifyHandler = onNotify;
  return { unlisten: mockUnlisten };
});

vi.mock('@matchly/db', () => ({
  SESSION_UPDATE_CHANNEL: 'session_update',
  sessionsRepo: {
    getPublicLiveProjection: mockGetPublicLiveProjection,
  },
  getSqlClient: () => ({
    listen: mockListen,
  }),
}));

const FORBIDDEN_KEYS = new Set(['email', 'gender', 'ownerUserId', 'clubId']);

function assertNoForbiddenKeys(value: unknown, path = '$'): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenKeys(item, `${path}[${index}]`));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, entryValue] of Object.entries(value)) {
      expect(
        FORBIDDEN_KEYS.has(key),
        `Found forbidden private key "${key}" at ${path}.${key}`,
      ).toBe(false);
      assertNoForbiddenKeys(entryValue, `${path}.${key}`);
    }
  }
}

function makeProjection(
  overrides: Partial<LiveDisplayProjection> = {},
): LiveDisplayProjection {
  return {
    shareCode: 'ABC234',
    clubName: 'Smash Lab Club',
    sessionName: 'Friday Night Open Play',
    sportId: 'badminton',
    queueMode: 'skill-band',
    status: 'active',
    levelScale: '7-tier',
    startedAt: 1700000000000,
    endedAt: null,
    courts: [
      {
        id: 'court-1',
        name: 'Court 1',
        format: 'doubles',
        skillBandMin: 3,
        skillBandMax: 4,
        sortOrder: 0,
        activeMatch: {
          id: 'match-1',
          format: 'doubles',
          teamA: [
            { id: 'p-1', name: 'Ava', level: 4 },
            { id: 'p-2', name: 'Ben', level: 3 },
          ],
          teamB: [
            { id: 'p-3', name: 'Chloe', level: 4 },
            { id: 'p-4', name: 'Dan', level: 3 },
          ],
          startedAt: 1700000100000,
        },
      },
    ],
    upNext: [
      {
        id: 'q-1',
        position: 1,
        kind: 'match',
        format: 'doubles',
        skillBandLabel: 'Intermediate – High Intermediate',
        skillBandMin: 3,
        skillBandMax: 4,
        teamA: [
          { id: 'p-5', name: 'Eli', level: 3 },
          { id: 'p-6', name: 'Fay', level: 4 },
        ],
        teamB: [
          { id: 'p-7', name: 'Gus', level: 3 },
          { id: 'p-8', name: 'Hana', level: 4 },
        ],
        isReady: true,
      },
    ],
    waitingOrder: [
      {
        id: 'p-9',
        name: 'Iris',
        level: 4,
        gamesPlayed: 1,
        waitSince: 1700000050000,
        deferPriority: null,
      },
    ],
    updatedAt: 1700000200000,
    ...overrides,
  };
}

async function readChunk(
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<string> {
  const result = await reader.read();
  if (result.done || !result.value) {
    return '';
  }
  return new TextDecoder().decode(result.value);
}

describe('Live Display Public API & SSE Hub', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    activeNotifyHandler = null;
    mockUnlisten.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('GET /api/live/[shareCode]', () => {
    it('returns 404 with no-store when shareCode does not exist', async () => {
      mockGetPublicLiveProjection.mockResolvedValueOnce(null);
      const { GET } = await import('@/app/api/live/[shareCode]/route');

      const response = await GET(
        new Request('http://localhost/api/live/missing'),
        { params: Promise.resolve({ shareCode: ' missing ' }) },
      );

      expect(mockGetPublicLiveProjection).toHaveBeenCalledWith('MISSING');
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ error: 'Live session not found.' });
    });

    it('returns 200 with Cache-Control: no-store and zero private keys', async () => {
      // Simulate accidental upstream leakage of private fields to confirm defense-in-depth stripping.
      const contaminated = {
        ...makeProjection(),
        ownerUserId: 'user-secret',
        clubId: 'club-secret',
        email: 'owner@club.example',
        courts: [
          {
            ...makeProjection().courts[0],
            clubId: 'club-secret',
            activeMatch: {
              ...makeProjection().courts[0].activeMatch!,
              teamA: [
                {
                  id: 'p-1',
                  name: 'Ava',
                  level: 4,
                  gender: 'FEMALE',
                  email: 'ava@example.com',
                },
                { id: 'p-2', name: 'Ben', level: 3 },
              ],
              teamB: [
                { id: 'p-3', name: 'Chloe', level: 4 },
                { id: 'p-4', name: 'Dan', level: 3 },
              ],
            },
          },
        ],
        waitingOrder: [
          {
            ...makeProjection().waitingOrder[0],
            gender: 'FEMALE',
            email: 'iris@example.com',
            clubId: 'club-secret',
          },
        ],
      };

      mockGetPublicLiveProjection.mockResolvedValueOnce(contaminated);
      const { GET } = await import('@/app/api/live/[shareCode]/route');

      const response = await GET(
        new Request('http://localhost/api/live/abc234'),
        { params: Promise.resolve({ shareCode: 'abc234' }) },
      );

      expect(mockGetPublicLiveProjection).toHaveBeenCalledWith('ABC234');
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');

      const body = await response.json();
      assertNoForbiddenKeys(body);
      expect(body.shareCode).toBe('ABC234');
      expect(body.clubName).toBe('Smash Lab Club');
      expect(body.sessionName).toBe('Friday Night Open Play');
      expect(body.waitingOrder).toHaveLength(1);
      expect(body.waitingOrder[0]).toEqual({
        id: 'p-9',
        name: 'Iris',
        level: 4,
        gamesPlayed: 1,
        waitSince: 1700000050000,
        deferPriority: null,
      });
    });

    it('returns status completed cleanly for ended sessions', async () => {
      mockGetPublicLiveProjection.mockResolvedValueOnce(
        makeProjection({
          status: 'completed',
          endedAt: 1700003600000,
          courts: [
            {
              ...makeProjection().courts[0],
              activeMatch: null,
            },
          ],
          upNext: [],
          waitingOrder: [],
        }),
      );
      const { GET } = await import('@/app/api/live/[shareCode]/route');

      const response = await GET(
        new Request('http://localhost/api/live/ABC234'),
        { params: Promise.resolve({ shareCode: 'ABC234' }) },
      );

      expect(response.status).toBe(200);
      const body = await response.json();
      assertNoForbiddenKeys(body);
      expect(body.status).toBe('completed');
      expect(body.endedAt).toBe(1700003600000);
    });

    it('preserves null player levels and 4-tier levelScale without fabricating Beginner (1)', async () => {
      mockGetPublicLiveProjection.mockResolvedValueOnce(
        makeProjection({
          levelScale: '4-tier',
          courts: [
            {
              ...makeProjection().courts[0],
              activeMatch: {
                id: 'match-null',
                format: 'singles',
                teamA: [{ id: 'p-1', name: 'Ava', level: null }],
                teamB: [{ id: 'p-2', name: 'Ben', level: 4 }],
                startedAt: 1700000100000,
              },
            },
          ],
          upNext: [
            {
              ...makeProjection().upNext[0],
              teamA: [{ id: 'p-5', name: 'Eli', level: null }],
              teamB: [{ id: 'p-7', name: 'Gus', level: 2 }],
            },
          ],
          waitingOrder: [
            {
              id: 'p-9',
              name: 'Iris',
              level: null,
              gamesPlayed: 0,
              waitSince: 1700000050000,
              deferPriority: null,
            },
          ],
        }),
      );
      const { GET } = await import('@/app/api/live/[shareCode]/route');

      const response = await GET(
        new Request('http://localhost/api/live/ABC234'),
        { params: Promise.resolve({ shareCode: 'ABC234' }) },
      );

      expect(response.status).toBe(200);
      const body = await response.json();
      assertNoForbiddenKeys(body);
      expect(body.levelScale).toBe('4-tier');
      expect(body.courts[0].activeMatch.teamA[0].level).toBeNull();
      expect(body.upNext[0].teamA[0].level).toBeNull();
      expect(body.waitingOrder[0].level).toBeNull();
    });

    it('renders LiveDisplayClient with frozen timer on completed session, 4-tier labels, and null levels', async () => {
      const React = await import('react');
      const { renderToStaticMarkup } = await import('react-dom/server');
      const { LiveDisplayClient } = await import(
        '@/components/live/LiveDisplayClient'
      );

      const startedAt = 1_700_000_000_000;
      const endedAt = startedAt + 125_000; // 02:05
      const html = renderToStaticMarkup(
        React.createElement(LiveDisplayClient, {
          initialProjection: makeProjection({
            status: 'completed',
            levelScale: '4-tier',
            startedAt,
            endedAt,
            updatedAt: endedAt + 600_000,
            courts: [
              {
                ...makeProjection().courts[0],
                activeMatch: {
                  id: 'match-ended',
                  format: 'singles',
                  teamA: [{ id: 'p-1', name: 'Ava', level: 4 }],
                  teamB: [{ id: 'p-2', name: 'Unrated Ben', level: null }],
                  startedAt,
                },
              },
            ],
            upNext: [
              {
                ...makeProjection().upNext[0],
                teamA: [{ id: 'p-5', name: 'Eli', level: 6 }],
                teamB: [{ id: 'p-7', name: 'Gus', level: null }],
              },
            ],
            waitingOrder: [
              {
                id: 'p-9',
                name: 'Iris',
                level: 2,
                gamesPlayed: 1,
                waitSince: startedAt,
                deferPriority: null,
              },
            ],
          }),
        }),
      );

      expect(html).toContain('02:05');
      expect(html).toContain('Session Ended');
      expect(html).not.toContain('H.Int');
      expect(html).not.toContain('H.Adv');
      expect(html).not.toContain('H.Beg');
      expect(html).toContain('Int');
      expect(html).toContain('Adv');
      expect(html).toContain('Beg');
      expect(html).toContain('>-<');
    });
  });

  describe('lib/sse-hub single-listener multiplexing', () => {
    it('shares one Postgres LISTEN connection across viewers and isolates errors', async () => {
      const { subscribeToShareCodeUpdates } = await import('@/lib/sse-hub');

      const throwingCb = vi.fn(() => {
        throw new Error('viewer socket already closed');
      });
      const healthySameCodeCb = vi.fn();
      const otherCodeCb = vi.fn();

      const unsub1 = await subscribeToShareCodeUpdates('abc234', throwingCb);
      const unsub2 = await subscribeToShareCodeUpdates('ABC234', healthySameCodeCb);
      const unsub3 = await subscribeToShareCodeUpdates('XYZ789', otherCodeCb);

      expect(mockListen).toHaveBeenCalledTimes(1);
      expect(mockListen).toHaveBeenCalledWith(
        'session_update',
        expect.any(Function),
        expect.any(Function),
      );

      activeNotifyHandler?.('abc234');
      expect(throwingCb).toHaveBeenCalledTimes(1);
      expect(healthySameCodeCb).toHaveBeenCalledTimes(1);
      expect(otherCodeCb).toHaveBeenCalledTimes(0);

      activeNotifyHandler?.('XYZ789');
      expect(otherCodeCb).toHaveBeenCalledTimes(1);

      await unsub1();
      await unsub1(); // idempotent
      expect(mockUnlisten).not.toHaveBeenCalled();

      await unsub2();
      expect(mockUnlisten).not.toHaveBeenCalled();

      await unsub3();
      expect(mockUnlisten).toHaveBeenCalledTimes(1);
    });

    it('re-establishes Postgres LISTEN when viewer B joins while viewer A unsubscribes mid-connect', async () => {
      const { subscribeToShareCodeUpdates } = await import('@/lib/sse-hub');

      let resolveFirstListen!: (handle: {
        unlisten: () => Promise<void>;
      }) => void;
      let firstOnNotify: ((payload: string) => void) | undefined;
      let firstOnListen: (() => void) | undefined;
      const firstUnlisten = vi.fn<() => Promise<void>>(async () => undefined);

      let secondOnNotify: ((payload: string) => void) | undefined;
      let secondOnListen: (() => void) | undefined;
      const secondUnlisten = vi.fn<() => Promise<void>>(async () => undefined);

      mockListen
        .mockImplementationOnce((_channel, onNotify, onListen) => {
          firstOnNotify = onNotify;
          firstOnListen = onListen;
          return new Promise<{ unlisten: () => Promise<void> }>((resolve) => {
            resolveFirstListen = resolve;
          });
        })
        .mockImplementationOnce(async (_channel, onNotify, onListen) => {
          secondOnNotify = onNotify;
          secondOnListen = onListen;
          return { unlisten: secondUnlisten };
        });

      const cbA = vi.fn();
      const cbB = vi.fn();

      // Viewer A starts connecting while client.listen #1 is still pending.
      const subAPromise = subscribeToShareCodeUpdates('ABC234', cbA);
      await vi.waitFor(() => {
        expect(mockListen).toHaveBeenCalledTimes(1);
      });

      // Simulate Viewer A unsubscribing (bumping generation) before listen #1 resolves.
      const hub = (
        globalThis as {
          __matchlySseHub?: {
            subscribers: Map<string, Set<() => void>>;
            generation: number;
          };
        }
      ).__matchlySseHub!;
      hub.subscribers.delete('ABC234');
      hub.generation += 1;

      // Viewer B subscribes while connectA is still in flight.
      const subBPromise = subscribeToShareCodeUpdates('ABC234', cbB);

      // Now listen #1 resolves with a stale generation and gets unlistened.
      resolveFirstListen({ unlisten: firstUnlisten });

      const [, unsubB] = await Promise.all([subAPromise, subBPromise]);

      expect(firstUnlisten).toHaveBeenCalledTimes(1);
      expect(mockListen).toHaveBeenCalledTimes(2);

      // Stale callbacks from listen #1 must be ignored by generation guard.
      firstOnListen?.();
      firstOnNotify?.('ABC234');
      expect(cbB).toHaveBeenCalledTimes(0);

      // Initial onListen on listen #2 records initial attach (no spurious fan-out);
      // a subsequent onListen signals reconnect and triggers catch-up fan-out.
      secondOnListen?.();
      expect(cbB).toHaveBeenCalledTimes(0);

      secondOnNotify?.('ABC234');
      expect(cbB).toHaveBeenCalledTimes(1);

      secondOnListen?.();
      expect(cbB).toHaveBeenCalledTimes(2);

      await unsubB();
      expect(secondUnlisten).toHaveBeenCalledTimes(1);
    });
  });

  describe('GET /api/live/[shareCode]/stream', () => {
    it('returns 404 without opening a Postgres listener for unknown shareCode', async () => {
      mockGetPublicLiveProjection.mockResolvedValueOnce(null);
      const { GET } = await import('@/app/api/live/[shareCode]/stream/route');

      const response = await GET(
        new Request('http://localhost/api/live/NOPE99/stream'),
        { params: Promise.resolve({ shareCode: 'NOPE99' }) },
      );

      expect(response.status).toBe(404);
      expect(mockListen).not.toHaveBeenCalled();
    });

    it('streams initial snapshot, pushes updates, sends 25s ping, and cleans up on abort', async () => {
      vi.useFakeTimers();
      const initial = makeProjection({ updatedAt: 1700000200000 });
      const updated = makeProjection({
        updatedAt: 1700000250000,
        sessionName: 'Friday Night Open Play (Updated)',
      });
      mockGetPublicLiveProjection
        .mockResolvedValueOnce(initial)
        .mockResolvedValueOnce(updated);

      const { GET } = await import('@/app/api/live/[shareCode]/stream/route');
      const abortController = new AbortController();
      const request = new Request('http://localhost/api/live/abc234/stream', {
        signal: abortController.signal,
      });

      const response = await GET(request, {
        params: Promise.resolve({ shareCode: 'abc234' }),
      });

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe(
        'text/event-stream; charset=utf-8',
      );
      expect(response.headers.get('cache-control')).toBe(
        'no-cache, no-transform',
      );
      expect(response.headers.get('connection')).toBe('keep-alive');
      expect(response.headers.get('x-accel-buffering')).toBe('no');

      const reader = response.body!.getReader();
      const firstChunk = await readChunk(reader);
      expect(firstChunk).toMatch(/^event: snapshot\ndata: .+\n\n$/);
      const firstPayload = JSON.parse(
        firstChunk.replace(/^event: snapshot\ndata: /, '').trim(),
      );
      assertNoForbiddenKeys(firstPayload);
      expect(firstPayload.updatedAt).toBe(1700000200000);

      // Push update for unrelated share code (ignored).
      activeNotifyHandler?.('OTHER1');
      // Push update for normalized share code (emits fresh snapshot).
      activeNotifyHandler?.('ABC234');

      const secondChunk = await readChunk(reader);
      expect(secondChunk).toMatch(/^event: snapshot\ndata: .+\n\n$/);
      const secondPayload = JSON.parse(
        secondChunk.replace(/^event: snapshot\ndata: /, '').trim(),
      );
      assertNoForbiddenKeys(secondPayload);
      expect(secondPayload.sessionName).toBe('Friday Night Open Play (Updated)');

      // Advance 25 seconds to verify keepalive comment frame.
      await vi.advanceTimersByTimeAsync(25_000);
      const pingChunk = await readChunk(reader);
      expect(pingChunk).toBe(': ping\n\n');

      // Abort request and verify listener unsubscribes cleanly.
      abortController.abort();
      await vi.waitFor(() => {
        expect(mockUnlisten).toHaveBeenCalledTimes(1);
      });
    });

    it('emits snapshot and closes immediately without subscribing when session is completed', async () => {
      mockGetPublicLiveProjection.mockResolvedValueOnce(
        makeProjection({ status: 'completed', endedAt: 1700003600000 }),
      );
      const { GET } = await import('@/app/api/live/[shareCode]/stream/route');

      const response = await GET(
        new Request('http://localhost/api/live/ABC234/stream'),
        { params: Promise.resolve({ shareCode: 'ABC234' }) },
      );

      expect(response.status).toBe(200);
      expect(mockListen).not.toHaveBeenCalled();

      const reader = response.body!.getReader();
      const firstChunk = await readChunk(reader);
      expect(firstChunk).toMatch(/^event: snapshot\ndata: .+\n\n$/);
      const payload = JSON.parse(
        firstChunk.replace(/^event: snapshot\ndata: /, '').trim(),
      );
      assertNoForbiddenKeys(payload);
      expect(payload.status).toBe('completed');

      const eof = await reader.read();
      expect(eof.done).toBe(true);
    });
  });
});

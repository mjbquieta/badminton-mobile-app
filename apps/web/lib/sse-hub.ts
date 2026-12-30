import { getSqlClient, SESSION_UPDATE_CHANNEL } from '@matchly/db';
import type {
  LiveDisplayCourt,
  LiveDisplayProjection,
  LiveDisplayQueueItem,
  LiveDisplayWaitingPlayer,
  MatchPlayerSnapshot,
} from '@matchly/types';

type ListenerHandle = {
  unlisten: () => Promise<void>;
};

type SseHubState = {
  subscribers: Map<string, Set<() => void>>;
  listenHandle: ListenerHandle | null;
  listenPromise: Promise<void> | null;
  unlistenPromise: Promise<void> | null;
  generation: number;
};

type GlobalWithSseHub = typeof globalThis & {
  __matchlySseHub?: SseHubState;
};

function getHubState(): SseHubState {
  const g = globalThis as GlobalWithSseHub;
  if (!g.__matchlySseHub) {
    g.__matchlySseHub = {
      subscribers: new Map(),
      listenHandle: null,
      listenPromise: null,
      unlistenPromise: null,
      generation: 0,
    };
  }
  return g.__matchlySseHub;
}

/** Normalize a public session share code consistently across HTTP, SSE, and DB lookups. */
export function normalizeShareCode(shareCode: string): string {
  return shareCode.trim().toUpperCase();
}

function sanitizeSnapshot(player: MatchPlayerSnapshot): MatchPlayerSnapshot {
  return {
    id: player.id,
    name: player.name,
    level: player.level ?? null,
  };
}

/**
 * Defense-in-depth allowlist serializer for public Live TV Display payloads.
 * Guarantees private fields (`email`, `gender`, `clubId`, `ownerUserId`) are never
 * serialized even if upstream projections change shape in the future.
 */
export function sanitizeLiveProjection(
  projection: LiveDisplayProjection,
): LiveDisplayProjection {
  const courts: LiveDisplayCourt[] = projection.courts.map((court) => ({
    id: court.id,
    name: court.name,
    format: court.format,
    skillBandMin: court.skillBandMin,
    skillBandMax: court.skillBandMax,
    sortOrder: court.sortOrder,
    activeMatch: court.activeMatch
      ? {
          id: court.activeMatch.id,
          format: court.activeMatch.format,
          teamA: court.activeMatch.teamA.map(sanitizeSnapshot),
          teamB: court.activeMatch.teamB.map(sanitizeSnapshot),
          startedAt: court.activeMatch.startedAt,
        }
      : null,
  }));

  const upNext: LiveDisplayQueueItem[] = projection.upNext.map((item) => ({
    id: item.id,
    position: item.position,
    kind: item.kind,
    format: item.format,
    skillBandLabel: item.skillBandLabel,
    skillBandMin: item.skillBandMin,
    skillBandMax: item.skillBandMax,
    teamA: item.teamA.map(sanitizeSnapshot),
    teamB: item.teamB.map(sanitizeSnapshot),
    isReady: item.isReady,
  }));

  const waitingOrder: LiveDisplayWaitingPlayer[] = projection.waitingOrder.map(
    (player) => ({
      id: player.id,
      name: player.name,
      level: player.level,
      gamesPlayed: player.gamesPlayed,
      waitSince: player.waitSince,
      deferPriority: player.deferPriority,
    }),
  );

  return {
    shareCode: normalizeShareCode(projection.shareCode),
    clubName: projection.clubName,
    sessionName: projection.sessionName,
    sportId: projection.sportId,
    queueMode: projection.queueMode,
    status: projection.status,
    levelScale: projection.levelScale,
    startedAt: projection.startedAt,
    endedAt: projection.endedAt,
    courts,
    upNext,
    waitingOrder,
    updatedAt: projection.updatedAt,
  };
}

function fanOutToSet(callbacks: Set<() => void>): void {
  // Snapshot the set so a callback mutating subscriptions cannot skip siblings.
  for (const callback of [...callbacks]) {
    try {
      callback();
    } catch {
      // Isolate individual viewer errors so other viewers continue receiving updates.
    }
  }
}

function fanOutShareCode(hub: SseHubState, rawPayload: string): void {
  const normalized = normalizeShareCode(rawPayload);
  const callbacks = hub.subscribers.get(normalized);
  if (callbacks) {
    fanOutToSet(callbacks);
  }
}

function fanOutAll(hub: SseHubState): void {
  for (const callbacks of hub.subscribers.values()) {
    fanOutToSet(callbacks);
  }
}

async function ensureListener(hub: SseHubState): Promise<void> {
  // Re-check in a loop so a subscriber joining during an aborted in-flight connect
  // starts a fresh listener instead of being stranded with listenHandle === null.
  while (!hub.listenHandle && hub.subscribers.size > 0) {
    if (hub.listenPromise) {
      await hub.listenPromise;
      continue;
    }

    const startGeneration = hub.generation;
    let hasListenedOnce = false;

    const connect = (async () => {
      // Wait for any in-flight unlisten to finish so it cannot cancel the new listener.
      if (hub.unlistenPromise) {
        await hub.unlistenPromise.catch(() => undefined);
      }

      if (hub.generation !== startGeneration || hub.subscribers.size === 0) {
        return;
      }

      const client = getSqlClient();
      const handle = await client.listen(
        SESSION_UPDATE_CHANNEL,
        (payload) => {
          if (hub.generation !== startGeneration) {
            return;
          }
          fanOutShareCode(hub, payload);
        },
        () => {
          if (hub.generation !== startGeneration) {
            return;
          }
          if (hasListenedOnce) {
            // Re-sync active viewers after postgres-js auto-reconnects.
            fanOutAll(hub);
          } else {
            hasListenedOnce = true;
          }
        },
      );

      if (hub.generation !== startGeneration || hub.subscribers.size === 0) {
        await handle.unlisten().catch(() => undefined);
        return;
      }

      hub.listenHandle = handle;
    })();

    hub.listenPromise = connect;
    try {
      await connect;
    } finally {
      if (hub.listenPromise === connect) {
        hub.listenPromise = null;
      }
    }
  }
}

function stopListenerIfIdle(hub: SseHubState): Promise<void> {
  if (hub.subscribers.size > 0) {
    return Promise.resolve();
  }

  hub.generation += 1;
  const handle = hub.listenHandle;
  hub.listenHandle = null;

  if (!handle) {
    return hub.unlistenPromise ?? Promise.resolve();
  }

  const cleanup = handle.unlisten().catch((error) => {
    console.error('[sse-hub] failed to unlisten Postgres channel', error);
  });
  hub.unlistenPromise = cleanup;
  return cleanup.finally(() => {
    if (hub.unlistenPromise === cleanup) {
      hub.unlistenPromise = null;
    }
  });
}

/**
 * Subscribe to real-time `session_update` updates for a single share code while
 * sharing ONE Postgres `LISTEN session_update` connection across the Node process.
 */
export async function subscribeToShareCodeUpdates(
  shareCode: string,
  onUpdate: () => void,
): Promise<() => Promise<void>> {
  const normalized = normalizeShareCode(shareCode);
  const hub = getHubState();

  let callbacks = hub.subscribers.get(normalized);
  if (!callbacks) {
    callbacks = new Set();
    hub.subscribers.set(normalized, callbacks);
  }
  callbacks.add(onUpdate);

  let unsubscribed = false;
  const unsubscribe = async (): Promise<void> => {
    if (unsubscribed) {
      return;
    }
    unsubscribed = true;
    const set = hub.subscribers.get(normalized);
    if (set) {
      set.delete(onUpdate);
      if (set.size === 0) {
        hub.subscribers.delete(normalized);
      }
    }
    await stopListenerIfIdle(hub);
  };

  try {
    await ensureListener(hub);
  } catch (error) {
    await unsubscribe();
    throw error;
  }

  return unsubscribe;
}

/** Return the number of active SSE subscribers (optionally scoped to a share code). */
export function getActiveLiveSubscriberCount(shareCode?: string): number {
  const hub = getHubState();
  if (shareCode !== undefined) {
    return hub.subscribers.get(normalizeShareCode(shareCode))?.size ?? 0;
  }
  let total = 0;
  for (const set of hub.subscribers.values()) {
    total += set.size;
  }
  return total;
}

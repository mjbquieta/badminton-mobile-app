'use client';

import {
  formatLevelLabel,
  getSportDefinition,
  normalizeLevelForScale,
} from '@matchly/core';
import type {
  LevelScale,
  LiveDisplayProjection,
  LiveDisplayQueueItem,
  SkillTier,
  SportId,
} from '@matchly/types';
import { Clock, Flag, Layers, Users } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { CourtCard } from '@/components/courts/CourtCard';
import { SportPill } from '@/components/SportPill';

export interface LiveDisplayClientProps {
  initialProjection: LiveDisplayProjection;
}

type ConnectionState = 'live' | 'reconnecting' | 'ended';

const POLL_INTERVAL_MS = 5_000;
const RECONNECT_DELAY_MS = 5_000;

function getSportDisplayName(sportId: SportId): string {
  try {
    return getSportDefinition(sportId).name;
  } catch {
    return sportId;
  }
}

function getLevelBadgeClasses(sportId: SportId): string {
  if (sportId === 'pickleball') {
    return 'border-orange-400/35 bg-orange-500/15 text-orange-200';
  }
  if (sportId === 'badminton') {
    return 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200';
  }
  return 'border-white/15 bg-white/10 text-zinc-200';
}

function CompactLevelBadge({
  level,
  sportId,
  levelScale,
}: {
  level: SkillTier | null;
  sportId: SportId;
  levelScale: LevelScale;
}) {
  if (level === null) {
    return (
      <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
        -
      </span>
    );
  }
  return (
    <span
      className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold leading-none ${getLevelBadgeClasses(
        sportId,
      )}`}
    >
      {formatLevelLabel(normalizeLevelForScale(level, levelScale), true)}
    </span>
  );
}

function UpNextCard({
  item,
  index,
  sportId,
  levelScale,
}: {
  item: LiveDisplayQueueItem;
  index: number;
  sportId: SportId;
  levelScale: LevelScale;
}) {
  const isFirst = index === 0;
  const isPickleball = sportId === 'pickleball';

  const cardClasses = isFirst
    ? isPickleball
      ? 'border-orange-500/60 bg-orange-500/10 shadow-lg shadow-orange-950/25'
      : 'border-emerald-500/60 bg-emerald-500/10 shadow-lg shadow-emerald-950/25'
    : 'border-white/10 bg-[#1B1B20]';

  const rankBadgeClasses = isFirst
    ? isPickleball
      ? 'bg-orange-500 text-zinc-950'
      : 'bg-emerald-400 text-zinc-950'
    : 'bg-white/10 text-zinc-200';

  const readyPillClasses = isPickleball
    ? 'border-orange-400/40 bg-orange-500/20 text-orange-200'
    : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200';

  const isPaddleStack = item.kind === 'stack';
  const allPlayers = [...item.teamA, ...item.teamB];

  return (
    <li className={`rounded-2xl border p-4 transition-colors ${cardClasses}`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center rounded-lg px-2.5 py-1 text-xs font-extrabold tracking-tight ${rankBadgeClasses}`}
          >
            #{index + 1}
            {isFirst ? ' · Get Ready!' : ''}
          </span>
          <span className="truncate text-xs font-medium text-zinc-300">
            {item.skillBandLabel}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-300">
            {item.format === 'singles' ? '1v1' : '2v2'}
          </span>
          {isPaddleStack && !item.isReady ? (
            <span className="rounded-md border border-amber-400/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
              Stacking
            </span>
          ) : isFirst ? (
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${readyPillClasses}`}
            >
              Ready
            </span>
          ) : null}
        </div>
      </div>

      {isPaddleStack && !item.isReady ? (
        <div className="flex flex-wrap gap-2">
          {allPlayers.length > 0 ? (
            allPlayers.map((player) => (
              <div
                key={player.id}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-zinc-950/60 px-2.5 py-1.5"
              >
                <span className="max-w-[140px] truncate text-sm font-semibold text-white">
                  {player.name}
                </span>
                <CompactLevelBadge
                  level={player.level}
                  sportId={sportId}
                  levelScale={levelScale}
                />
              </div>
            ))
          ) : (
            <span className="text-xs text-zinc-400">Waiting for paddles…</span>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="min-w-0 space-y-1.5">
            {item.teamA.map((player) => (
              <div
                key={player.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-zinc-950/65 px-2.5 py-1.5"
              >
                <span className="truncate text-sm font-semibold text-white">
                  {player.name}
                </span>
                <CompactLevelBadge
                  level={player.level}
                  sportId={sportId}
                  levelScale={levelScale}
                />
              </div>
            ))}
          </div>

          <span className="px-1 text-[10px] font-extrabold uppercase tracking-widest text-zinc-500">
            vs
          </span>

          <div className="min-w-0 space-y-1.5">
            {item.teamB.map((player) => (
              <div
                key={player.id}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-zinc-950/65 px-2.5 py-1.5"
              >
                <span className="truncate text-sm font-semibold text-white">
                  {player.name}
                </span>
                <CompactLevelBadge
                  level={player.level}
                  sportId={sportId}
                  levelScale={levelScale}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Zero-login high-contrast dark scoreboard designed for 16:9 venue TVs and mobile phones.
 * Connects via SSE (`/api/live/[shareCode]/stream`) with automatic reconnect and
 * 5s fallback polling to `/api/live/[shareCode]` while disconnected.
 */
export function LiveDisplayClient({
  initialProjection,
}: LiveDisplayClientProps) {
  const [projection, setProjection] =
    useState<LiveDisplayProjection>(initialProjection);
  const [connectionState, setConnectionState] = useState<ConnectionState>(() =>
    initialProjection.status === 'completed' ? 'ended' : 'live',
  );

  const shareCode = projection.shareCode;
  const isCompleted = projection.status === 'completed';

  useEffect(() => {
    if (isCompleted) {
      setConnectionState('ended');
      return;
    }

    let disposed = false;
    let pollTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let eventSource: EventSource | null = null;

    const encodedCode = encodeURIComponent(shareCode);
    const streamUrl = `/api/live/${encodedCode}/stream`;
    const pollUrl = `/api/live/${encodedCode}`;

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const stopReconnect = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const closeEventSource = () => {
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    };

    const closeAll = () => {
      stopPolling();
      stopReconnect();
      closeEventSource();
    };

    const applySnapshot = (next: LiveDisplayProjection) => {
      if (disposed) {
        return;
      }
      setProjection(next);
      if (next.status === 'completed') {
        setConnectionState('ended');
        closeAll();
      } else {
        setConnectionState('live');
      }
    };

    const pollOnce = async () => {
      if (disposed) {
        return;
      }
      try {
        const response = await fetch(pollUrl, { cache: 'no-store' });
        if (!response.ok) {
          return;
        }
        const next = (await response.json()) as LiveDisplayProjection;
        if (disposed) {
          return;
        }
        setProjection(next);
        if (next.status === 'completed') {
          setConnectionState('ended');
          closeAll();
        }
      } catch {
        // Keep retrying silently while offline.
      }
    };

    const startFallbackPolling = () => {
      if (disposed || pollTimer !== null) {
        return;
      }
      pollTimer = window.setInterval(() => {
        void pollOnce();
      }, POLL_INTERVAL_MS);
    };

    const scheduleReconnect = () => {
      if (
        disposed ||
        reconnectTimer !== null ||
        typeof EventSource === 'undefined'
      ) {
        return;
      }
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (!disposed) {
          connectEventSource();
        }
      }, RECONNECT_DELAY_MS);
    };

    const connectEventSource = () => {
      if (disposed || typeof EventSource === 'undefined') {
        return;
      }
      closeEventSource();
      const source = new EventSource(streamUrl);
      eventSource = source;

      source.onopen = () => {
        if (disposed || eventSource !== source) {
          return;
        }
        stopPolling();
        stopReconnect();
        setConnectionState('live');
      };

      source.addEventListener('snapshot', (event) => {
        if (disposed || eventSource !== source) {
          return;
        }
        try {
          const parsed = JSON.parse(
            (event as MessageEvent<string>).data,
          ) as LiveDisplayProjection;
          stopPolling();
          stopReconnect();
          applySnapshot(parsed);
        } catch {
          // Ignore malformed frame and wait for next update.
        }
      });

      source.onerror = () => {
        if (disposed || eventSource !== source) {
          return;
        }
        setConnectionState('reconnecting');
        startFallbackPolling();
        // Browsers do not auto-reconnect after non-200 responses (e.g. 503/500),
        // which transition EventSource permanently to CLOSED.
        if (source.readyState === EventSource.CLOSED) {
          closeEventSource();
          scheduleReconnect();
        }
      };
    };

    if (typeof EventSource === 'undefined') {
      setConnectionState('reconnecting');
      startFallbackPolling();
      return () => {
        disposed = true;
        closeAll();
      };
    }

    connectEventSource();

    return () => {
      disposed = true;
      closeAll();
    };
  }, [shareCode, isCompleted]);

  const sportName = getSportDisplayName(projection.sportId);
  const courtGridClass =
    projection.courts.length === 1
      ? 'grid-cols-1 max-w-4xl'
      : projection.courts.length >= 5
        ? 'grid-cols-1 md:grid-cols-2 2xl:grid-cols-3'
        : 'grid-cols-1 md:grid-cols-2';

  const statusPill = isCompleted ? (
    <span className="inline-flex items-center gap-2 rounded-full border border-zinc-600/60 bg-zinc-800/80 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-300">
      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Session Ended</span>
    </span>
  ) : connectionState === 'live' ? (
    <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
      </span>
      <span>LIVE</span>
    </span>
  ) : (
    <span className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
      <span
        className="h-2.5 w-2.5 rounded-full bg-amber-400"
        aria-hidden="true"
      />
      <span>Reconnecting...</span>
    </span>
  );

  return (
    <div className="min-h-screen bg-[#111114] text-white">
      {/* Top scoreboard header */}
      <header className="border-b border-white/10 bg-[#151519]">
        <div className="mx-auto flex max-w-[1920px] flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="truncate text-xs font-semibold uppercase tracking-[0.18em] text-zinc-400">
                {projection.clubName}
              </span>
              <SportPill
                sportId={projection.sportId}
                label={sportName}
                tone="dark"
              />
            </div>
            <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight text-white sm:text-3xl lg:text-4xl">
              {projection.sessionName}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-1.5 text-center sm:block">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                Code
              </span>
              <span className="font-mono text-sm font-bold tracking-[0.2em] text-zinc-100">
                {projection.shareCode}
              </span>
            </div>
            {statusPill}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1920px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {isCompleted && (
          <section
            role="status"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-700 bg-zinc-900/90 px-5 py-4 shadow-lg"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-zinc-200">
                <Flag className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">
                  Session Ended
                </h2>
                <p className="text-sm text-zinc-400">
                  This live session has wrapped up. Thanks for playing!
                </p>
              </div>
            </div>
            {projection.endedAt && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-zinc-950/60 px-3 py-1.5 text-xs font-medium text-zinc-300">
                <Clock className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
                <span suppressHydrationWarning>
                  Ended{' '}
                  {new Date(projection.endedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </span>
            )}
          </section>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Live Courts Stage */}
          <section aria-labelledby="live-courts-heading" className="xl:col-span-8">
            <div className="mb-3.5 flex items-center justify-between">
              <h2
                id="live-courts-heading"
                className="text-sm font-bold uppercase tracking-[0.16em] text-zinc-300"
              >
                Live Courts
              </h2>
              <span className="text-xs font-semibold tabular-nums text-zinc-400">
                {projection.courts.filter((c) => c.activeMatch !== null).length}{' '}
                / {projection.courts.length} active
              </span>
            </div>

            {projection.courts.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#1B1B20] px-6 py-12 text-center text-sm text-zinc-400">
                No courts configured for this session yet.
              </div>
            ) : (
              <div className={`grid gap-4 lg:gap-5 ${courtGridClass}`}>
                {projection.courts.map((court) => (
                  <CourtCard
                    key={court.id}
                    sportId={projection.sportId}
                    levelScale={projection.levelScale}
                    court={court}
                    activeMatch={court.activeMatch}
                    nowMs={
                      isCompleted
                        ? (projection.endedAt ?? projection.updatedAt)
                        : undefined
                    }
                    readOnly
                    large
                  />
                ))}
              </div>
            )}
          </section>

          {/* Up Next & Waiting Order sidebar */}
          <aside className="space-y-6 xl:col-span-4">
            {/* Up Next */}
            <section
              aria-labelledby="up-next-heading"
              className="rounded-2xl border border-white/10 bg-[#16161B] p-4 sm:p-5"
            >
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers
                    className="h-4 w-4 text-zinc-400"
                    aria-hidden="true"
                  />
                  <h2
                    id="up-next-heading"
                    className="text-sm font-bold uppercase tracking-[0.16em] text-zinc-200"
                  >
                    Up Next
                  </h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-bold tabular-nums text-zinc-300">
                  {projection.upNext.length}
                </span>
              </div>

              {projection.upNext.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-zinc-400">
                  {isCompleted
                    ? 'No remaining queued matches.'
                    : 'No matches queued yet.'}
                </p>
              ) : (
                <ol className="space-y-3">
                  {projection.upNext.map((item, index) => (
                    <UpNextCard
                      key={item.id}
                      item={item}
                      index={index}
                      sportId={projection.sportId}
                      levelScale={projection.levelScale}
                    />
                  ))}
                </ol>
              )}
            </section>

            {/* Waiting Order */}
            <section
              aria-labelledby="waiting-order-heading"
              className="rounded-2xl border border-white/10 bg-[#16161B] p-4 sm:p-5"
            >
              <div className="mb-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users
                    className="h-4 w-4 text-zinc-400"
                    aria-hidden="true"
                  />
                  <h2
                    id="waiting-order-heading"
                    className="text-sm font-bold uppercase tracking-[0.16em] text-zinc-200"
                  >
                    Waiting Order
                  </h2>
                </div>
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-bold tabular-nums text-zinc-300">
                  {projection.waitingOrder.length}
                </span>
              </div>

              {projection.waitingOrder.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-zinc-400">
                  {isCompleted
                    ? 'Session complete.'
                    : 'Everyone is on court or queued.'}
                </p>
              ) : (
                <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1">
                  {projection.waitingOrder.map((player, index) => (
                    <li
                      key={player.id}
                      className="flex min-w-0 items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#1E1E24] px-3 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="w-6 shrink-0 text-right font-mono text-xs font-bold tabular-nums text-zinc-500">
                          {index + 1}.
                        </span>
                        <span className="truncate text-sm font-semibold text-white">
                          {player.name}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className="text-[11px] font-medium tabular-nums text-zinc-400"
                          aria-label={`${player.gamesPlayed} games played`}
                        >
                          {player.gamesPlayed}g
                        </span>
                        <CompactLevelBadge
                          level={player.level}
                          sportId={projection.sportId}
                          levelScale={projection.levelScale}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

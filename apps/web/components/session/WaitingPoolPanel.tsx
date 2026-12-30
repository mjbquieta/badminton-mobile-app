'use client';

import {
  formatLevelLabel,
  getVisibleSkillTiers,
  normalizeLevelForScale,
  sortWaitingPool,
} from '@matchly/core';
import type {
  Gender,
  LevelScale,
  Player,
  QueueItem,
  SessionPlayer,
  SessionPlayerAvailability,
  SkillTier,
  SportId,
} from '@matchly/types';
import {
  Clock,
  Layers,
  Pause,
  Play,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';

export interface WaitingPoolPanelProps {
  sportId: SportId;
  levelScale: LevelScale;
  sessionPlayers: SessionPlayer[];
  playersById: Map<string, Player>;
  onCourtPlayerIds: ReadonlySet<string>;
  queuedPlayerIds: ReadonlySet<string>;
  isCompleted: boolean;
  isBusy: boolean;
  nowMs: number;
  /** Optional target stack when in paddle-stack mode so waiting players can 1-click drop paddles. */
  targetStack?: QueueItem | null;
  onDropPaddle?: (playerId: string) => void;
  onToggleStatus: (
    playerId: string,
    nextStatus: SessionPlayerAvailability,
  ) => void;
  onAddWalkIn: (payload: {
    name: string;
    gender: Gender;
    level: SkillTier;
  }) => Promise<void>;
}

function formatWaitDuration(waitSince: number, nowMs: number): string {
  const diffSeconds = Math.max(0, Math.floor((nowMs - waitSince) / 1000));
  if (diffSeconds < 60) {
    return `${diffSeconds}s`;
  }
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

function GenderBadge({ gender }: { gender: Gender }) {
  return (
    <span
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[10px] font-bold ${
        gender === 'FEMALE'
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-sky-200 bg-sky-50 text-sky-800'
      }`}
      title={gender === 'FEMALE' ? 'Female' : 'Male'}
    >
      {gender === 'FEMALE' ? 'F' : 'M'}
    </span>
  );
}

export function WaitingPoolPanel({
  sportId,
  levelScale,
  sessionPlayers,
  playersById,
  onCourtPlayerIds,
  queuedPlayerIds,
  isCompleted,
  isBusy,
  nowMs,
  targetStack = null,
  onDropPaddle,
  onToggleStatus,
  onAddWalkIn,
}: WaitingPoolPanelProps) {
  const visibleTiers = useMemo(
    () => getVisibleSkillTiers(levelScale),
    [levelScale],
  );
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInGender, setWalkInGender] = useState<Gender>('MALE');
  const [walkInLevel, setWalkInLevel] = useState<SkillTier>(
    visibleTiers.includes(3) ? 3 : visibleTiers[0],
  );
  const [walkInError, setWalkInError] = useState<string | null>(null);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);

  const isPickleball = sportId === 'pickleball';
  const busyPlayerIds = useMemo(() => {
    const combined = new Set<string>(onCourtPlayerIds);
    for (const id of queuedPlayerIds) {
      combined.add(id);
    }
    return combined;
  }, [onCourtPlayerIds, queuedPlayerIds]);

  const waitingOrdered = useMemo(
    () => sortWaitingPool(sessionPlayers, busyPlayerIds),
    [sessionPlayers, busyPlayerIds],
  );

  const awayPlayers = useMemo(
    () =>
      sessionPlayers
        .filter((sp) => sp.status === 'away')
        .sort((a, b) => {
          const nameA = playersById.get(a.playerId)?.name ?? '';
          const nameB = playersById.get(b.playerId)?.name ?? '';
          return nameA.localeCompare(nameB);
        }),
    [sessionPlayers, playersById],
  );

  async function handleWalkInSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = walkInName.trim();
    if (!trimmed) {
      setWalkInError('Enter the walk-in player name.');
      return;
    }
    setWalkInError(null);
    setWalkInSubmitting(true);
    try {
      await onAddWalkIn({
        name: trimmed,
        gender: walkInGender,
        level: walkInLevel,
      });
      setWalkInName('');
      setWalkInOpen(false);
    } catch (error) {
      setWalkInError(
        error instanceof Error ? error.message : 'Failed to add walk-in player.',
      );
    } finally {
      setWalkInSubmitting(false);
    }
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-canvas-border px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          <h2 className="text-sm font-bold tracking-tight text-ink">
            Waiting Pool
          </h2>
          <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-bold tabular-nums text-ink border border-canvas-border">
            {waitingOrdered.length}
          </span>
        </div>

        {!isCompleted && (
          <button
            type="button"
            onClick={() => {
              setWalkInError(null);
              setWalkInOpen((open) => !open);
            }}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
              walkInOpen
                ? 'border-ink bg-stage text-white'
                : 'border-canvas-border bg-white text-ink hover:bg-canvas'
            }`}
          >
            {walkInOpen ? (
              <>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Close</span>
              </>
            ) : (
              <>
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Walk-in Player</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline walk-in form */}
      {walkInOpen && !isCompleted && (
        <form
          onSubmit={handleWalkInSubmit}
          className="space-y-3 border-b border-canvas-border bg-canvas p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink">
              Add Walk-in (saves to club roster)
            </span>
          </div>
          <div className="space-y-2.5">
            <input
              type="text"
              value={walkInName}
              onChange={(event) => setWalkInName(event.target.value)}
              placeholder="Player full name"
              className="w-full rounded-xl border border-canvas-border bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-canvas-border bg-white p-1">
                {(['MALE', 'FEMALE'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setWalkInGender(g)}
                    className={`rounded-lg py-1.5 text-xs font-bold transition-colors ${
                      walkInGender === g
                        ? 'bg-stage text-white'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {g === 'MALE' ? 'M' : 'F'}
                  </button>
                ))}
              </div>
              <select
                value={walkInLevel}
                onChange={(event) =>
                  setWalkInLevel(Number(event.target.value) as SkillTier)
                }
                aria-label="Walk-in player skill level"
                className="rounded-xl border border-canvas-border bg-white px-2.5 py-2 text-xs font-semibold text-ink focus:border-ink focus:outline-none"
              >
                {visibleTiers.map((tier) => (
                  <option key={tier} value={tier}>
                    {formatLevelLabel(tier, false)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {walkInError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {walkInError}
            </p>
          )}
          <button
            type="submit"
            disabled={walkInSubmitting || isBusy}
            className={`inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
              isPickleball
                ? 'bg-orange-700 text-white hover:bg-orange-800'
                : 'bg-badminton text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {walkInSubmitting ? 'Adding...' : 'Check In Walk-in Player'}
            </span>
          </button>
        </form>
      )}

      {/* Quick session counts */}
      <div className="grid grid-cols-3 divide-x divide-canvas-border border-b border-canvas-border bg-canvas/60 text-center text-[11px] font-medium text-ink-muted">
        <div className="py-2">
          <span className="font-bold tabular-nums text-ink">
            {onCourtPlayerIds.size}
          </span>{' '}
          On Court
        </div>
        <div className="py-2">
          <span className="font-bold tabular-nums text-ink">
            {queuedPlayerIds.size}
          </span>{' '}
          Queued
        </div>
        <div className="py-2">
          <span className="font-bold tabular-nums text-ink">
            {awayPlayers.length}
          </span>{' '}
          Away
        </div>
      </div>

      {/* Drop paddle hint banner in paddle-stack mode */}
      {targetStack && !isCompleted && onDropPaddle && (
        <div
          className={`flex items-center gap-2 border-b px-4 py-2 text-xs font-medium ${
            isPickleball
              ? 'border-orange-200 bg-orange-50 text-orange-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            Tap <strong>+ Stack</strong> on any player to drop their paddle into{' '}
            <strong>Stack #{targetStack.position + 1}</strong>
          </span>
        </div>
      )}

      {/* Active Waiting List */}
      <div className="divide-y divide-canvas-border">
        {waitingOrdered.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-semibold text-ink-muted">
              No players waiting on the bench
            </p>
            <p className="mt-1 text-xs text-ink-subtle">
              Players appear here as soon as matches finish, or add a walk-in
              above.
            </p>
          </div>
        ) : (
          waitingOrdered.map((sp) => {
            const player = playersById.get(sp.playerId);
            if (!player) {
              return null;
            }
            const rawLevel = player.sportLevels[sportId];
            const levelLabel =
              rawLevel !== undefined
                ? formatLevelLabel(
                    normalizeLevelForScale(rawLevel, levelScale),
                    true,
                  )
                : '—';
            const isQueuedNext = sp.deferPriority === 'next';

            return (
              <div
                key={sp.playerId}
                className={`flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-canvas/70 ${
                  isQueuedNext ? 'bg-amber-50/60' : ''
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GenderBadge gender={player.gender} />
                    <span className="truncate text-sm font-semibold text-ink">
                      {player.name}
                    </span>
                    {isQueuedNext && (
                      <span className="inline-flex shrink-0 items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Queued Next
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-muted">
                    <span className="rounded border border-canvas-border bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink">
                      {levelLabel}
                    </span>
                    <span className="tabular-nums font-medium">
                      {sp.gamesPlayed} {sp.gamesPlayed === 1 ? 'game' : 'games'}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 tabular-nums"
                      suppressHydrationWarning
                    >
                      <Clock className="h-3 w-3 opacity-70" aria-hidden="true" />
                      {formatWaitDuration(sp.waitSince, nowMs)}
                    </span>
                  </div>
                </div>

                {!isCompleted && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {targetStack && onDropPaddle && (
                      <button
                        type="button"
                        onClick={() => onDropPaddle(sp.playerId)}
                        disabled={isBusy}
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                          isPickleball
                            ? 'bg-orange-700 text-white hover:bg-orange-800'
                            : 'bg-badminton text-zinc-950 hover:bg-emerald-400'
                        }`}
                        title={`Drop paddle into Stack #${targetStack.position + 1}`}
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Stack</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleStatus(sp.playerId, 'away')}
                      disabled={isBusy}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-canvas-border bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50"
                      title="Mark player Away"
                    >
                      <Pause className="h-3 w-3" aria-hidden="true" />
                      <span>Away</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Dimmed Away players section */}
      {awayPlayers.length > 0 && (
        <div className="border-t border-canvas-border bg-canvas/80">
          <div className="flex items-center justify-between px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-ink-subtle">
            <span>Away / Paused</span>
            <span className="tabular-nums">{awayPlayers.length}</span>
          </div>
          <div className="divide-y divide-canvas-border/70">
            {awayPlayers.map((sp) => {
              const player = playersById.get(sp.playerId);
              if (!player) {
                return null;
              }
              const rawLevel = player.sportLevels[sportId];
              const levelLabel =
                rawLevel !== undefined
                  ? formatLevelLabel(
                      normalizeLevelForScale(rawLevel, levelScale),
                      true,
                    )
                  : '—';

              return (
                <div
                  key={sp.playerId}
                  className="flex items-center justify-between gap-2 px-4 py-2 opacity-65 transition-opacity hover:opacity-100"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <GenderBadge gender={player.gender} />
                    <span className="truncate text-xs font-semibold text-ink-muted line-through decoration-zinc-400">
                      {player.name}
                    </span>
                    <span className="rounded border border-canvas-border bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-subtle">
                      {levelLabel}
                    </span>
                    <span className="text-[10px] tabular-nums text-ink-subtle">
                      {sp.gamesPlayed}G
                    </span>
                  </div>

                  {!isCompleted && (
                    <button
                      type="button"
                      onClick={() => onToggleStatus(sp.playerId, 'active')}
                      disabled={isBusy}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      <span>Active</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

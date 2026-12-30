'use client';

import {
  formatLevelLabel,
  isLevelInBand,
  normalizeLevelForScale,
} from '@matchly/core';
import type {
  LevelScale,
  Player,
  QueueItem,
  SessionPlayer,
  SkillTier,
  SportId,
  SwapDisposition,
} from '@matchly/types';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowUp,
  ArrowDown,
  PauseCircle,
  Search,
  Sparkles,
  UserMinus,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

export interface SwapPlayerModalProps {
  open: boolean;
  onClose: () => void;
  sportId: SportId;
  levelScale: LevelScale;
  queueItem: QueueItem | null;
  removedPlayer: Player | null;
  /** Active waiting pool players already sorted by fairness (not on court, not queued). */
  waitingCandidates: Array<{
    sessionPlayer: SessionPlayer;
    player: Player;
    level: SkillTier | null;
  }>;
  isBusy: boolean;
  onConfirm: (payload: {
    targetQueueItemId: string;
    removedPlayerId: string;
    replacementPlayerId: string | null;
    disposition: SwapDisposition;
  }) => Promise<void>;
}

const DISPOSITION_OPTIONS: ReadonlyArray<{
  value: SwapDisposition;
  title: string;
  description: string;
  icon: typeof ArrowUp;
  selectedClasses: string;
}> = [
  {
    value: 'queue_next',
    title: 'Queue next (fits their level)',
    description:
      'Places them into the next compatible open stack or pins them first in the waiting pool.',
    icon: ArrowUp,
    selectedClasses:
      'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-500/25',
  },
  {
    value: 'queue_last',
    title: 'Queue last (fits their level)',
    description:
      'Moves them to the back of their level rotation so everyone currently waiting plays first.',
    icon: ArrowDown,
    selectedClasses:
      'border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-500/25',
  },
  {
    value: 'pause_away',
    title: 'Pause / Mark Away',
    description:
      'Removes them from active rotation until they tap back in (restroom, rest, or leaving early).',
    icon: PauseCircle,
    selectedClasses:
      'border-zinc-800 bg-zinc-100 text-zinc-950 ring-2 ring-zinc-700/20',
  },
];

function GenderBadge({ gender }: { gender: Player['gender'] }) {
  return (
    <span
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold ${
        gender === 'FEMALE'
          ? 'bg-rose-100 text-rose-800 border border-rose-200'
          : 'bg-sky-100 text-sky-800 border border-sky-200'
      }`}
      title={gender === 'FEMALE' ? 'Female' : 'Male'}
    >
      {gender === 'FEMALE' ? 'F' : 'M'}
    </span>
  );
}

export function SwapPlayerModal({
  open,
  onClose,
  sportId,
  levelScale,
  queueItem,
  removedPlayer,
  waitingCandidates,
  isBusy,
  onConfirm,
}: SwapPlayerModalProps) {
  const [search, setSearch] = useState('');
  const [selectedReplacementId, setSelectedReplacementId] = useState<
    string | null | undefined
  >(undefined);
  const [disposition, setDisposition] = useState<SwapDisposition | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isStack = queueItem?.kind === 'stack';

  useEffect(() => {
    if (!open) {
      return;
    }
    setSearch('');
    setSelectedReplacementId(undefined);
    setDisposition(null);
    setError(null);
  }, [open, queueItem?.id, removedPlayer?.id]);

  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !isBusy) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, isBusy, onClose]);

  const sortedFilteredCandidates = useMemo(() => {
    if (!queueItem) {
      return [];
    }
    const query = search.trim().toLowerCase();
    const filtered = waitingCandidates.filter((entry) =>
      query ? entry.player.name.toLowerCase().includes(query) : true,
    );

    const compatible: typeof filtered = [];
    const others: typeof filtered = [];
    for (const entry of filtered) {
      if (
        entry.level !== null &&
        isLevelInBand(entry.level, queueItem.skillBandMin, queueItem.skillBandMax)
      ) {
        compatible.push(entry);
      } else {
        others.push(entry);
      }
    }
    return [
      ...compatible.map((entry) => ({ ...entry, compatible: true })),
      ...others.map((entry) => ({ ...entry, compatible: false })),
    ];
  }, [waitingCandidates, queueItem, search]);

  if (!open || !queueItem || !removedPlayer) {
    return null;
  }

  const isPickleball = sportId === 'pickleball';
  const removedLevel = removedPlayer.sportLevels[sportId] ?? null;
  const confirmButtonClass = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';

  const replacementReady = isStack
    ? selectedReplacementId !== undefined
    : typeof selectedReplacementId === 'string' && selectedReplacementId.length > 0;
  const canConfirm = Boolean(disposition && replacementReady && !isBusy);

  async function handleConfirm() {
    if (!queueItem || !removedPlayer || !disposition) {
      return;
    }
    if (!replacementReady) {
      setError(
        isStack
          ? 'Select a replacement player or leave the slot open before confirming.'
          : 'Select a replacement player before confirming.',
      );
      return;
    }
    setError(null);
    try {
      await onConfirm({
        targetQueueItemId: queueItem.id,
        removedPlayerId: removedPlayer.id,
        replacementPlayerId: selectedReplacementId ?? null,
        disposition,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Failed to swap player.',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="swap-player-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel text-ink shadow-2xl">
        <div
          className={`h-1.5 w-full shrink-0 ${
            isPickleball ? 'bg-pickleball' : 'bg-badminton'
          }`}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-canvas-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ArrowLeftRight
                className="h-4 w-4 shrink-0 text-ink-muted"
                aria-hidden="true"
              />
              <h2
                id="swap-player-modal-title"
                className="truncate text-lg font-bold tracking-tight text-ink"
              >
                Swap {removedPlayer.name}
              </h2>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <GenderBadge gender={removedPlayer.gender} />
                {removedLevel !== null
                  ? formatLevelLabel(
                      normalizeLevelForScale(removedLevel, levelScale),
                      true,
                    )
                  : 'Unrated'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isStack ? 'Paddle Stack' : 'Match'} #{queueItem.position + 1} (
                {queueItem.skillBandLabel})
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-canvas-border text-ink-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Step 1: Replacement selector */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                1. Choose Replacement
              </h3>
              <span className="text-[11px] font-medium text-ink-subtle">
                Band-compatible players listed first
              </span>
            </div>

            {isStack && (
              <button
                type="button"
                onClick={() => setSelectedReplacementId(null)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                  selectedReplacementId === null
                    ? 'border-ink bg-stage text-white'
                    : 'border-canvas-border bg-canvas text-ink hover:bg-zinc-100'
                }`}
              >
                <UserMinus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <span className="block font-bold">Leave slot open</span>
                  <span
                    className={`block text-[11px] ${
                      selectedReplacementId === null
                        ? 'text-zinc-300'
                        : 'text-ink-muted'
                    }`}
                  >
                    Pull {removedPlayer.name}&apos;s paddle and keep this stack
                    filling
                  </span>
                </div>
              </button>
            )}

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search active waiting players..."
                className="w-full rounded-xl border border-canvas-border bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-canvas-border bg-canvas p-2">
              {sortedFilteredCandidates.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-ink-muted">
                  {waitingCandidates.length === 0
                    ? 'No active waiting players available to swap in.'
                    : 'No waiting players match your search.'}
                </p>
              ) : (
                sortedFilteredCandidates.map((entry) => {
                  const isSelected = selectedReplacementId === entry.player.id;
                  const levelLabel =
                    entry.level !== null
                      ? formatLevelLabel(
                          normalizeLevelForScale(entry.level, levelScale),
                          true,
                        )
                      : 'Unrated';
                  return (
                    <button
                      key={entry.player.id}
                      type="button"
                      onClick={() => setSelectedReplacementId(entry.player.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-500/30'
                          : entry.compatible
                            ? 'border-emerald-200 bg-white hover:border-emerald-400'
                            : 'border-transparent bg-white hover:border-canvas-border'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <GenderBadge gender={entry.player.gender} />
                        <span className="truncate text-sm font-semibold text-ink">
                          {entry.player.name}
                        </span>
                        {entry.compatible && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            Fits band
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[11px] font-medium text-ink-muted">
                          {entry.sessionPlayer.gamesPlayed}G
                        </span>
                        <span className="rounded border border-canvas-border bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink">
                          {levelLabel}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* Step 2: Mandatory 3-choice disposition */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                2. What should happen to {removedPlayer.name}?
              </h3>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                Required
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {DISPOSITION_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isSelected = disposition === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setDisposition(option.value)}
                    aria-pressed={isSelected}
                    className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? option.selectedClasses
                        : 'border-canvas-border bg-white text-ink hover:bg-canvas'
                    }`}
                  >
                    <Icon
                      className="mt-0.5 h-4 w-4 shrink-0 opacity-85"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold leading-snug">
                        {option.title}
                      </span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        {option.description}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-canvas-border bg-canvas px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="min-h-[42px] rounded-xl border border-canvas-border bg-white px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:text-ink disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-bold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${confirmButtonClass}`}
          >
            <span>{isBusy ? 'Confirming...' : 'Confirm Swap'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

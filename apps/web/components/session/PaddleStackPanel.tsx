'use client';

import {
  formatLevelLabel,
  getRequiredPlayerCount,
  getSkillBandPresets,
  isLevelInBand,
  isStackReady,
  normalizeLevelForScale,
} from '@matchly/core';
import type {
  LevelScale,
  MatchFormat,
  Player,
  QueueItem,
  SessionCourt,
  SessionPlayer,
  SkillBand,
  SkillTier,
  SportId,
} from '@matchly/types';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';

export interface PaddleStackPanelProps {
  sportId: SportId;
  levelScale: LevelScale;
  queueItems: QueueItem[];
  courts: SessionCourt[];
  playersById: Map<string, Player>;
  waitingCandidates: Array<{
    sessionPlayer: SessionPlayer;
    player: Player;
    level: SkillTier | null;
  }>;
  selectedBand: SkillBand;
  onSelectBand: (band: SkillBand) => void;
  selectedFormat: MatchFormat;
  onSelectFormat: (format: MatchFormat) => void;
  activeStackId: string | null;
  onSelectActiveStackId: (stackId: string | null) => void;
  isCompleted: boolean;
  isBusy: boolean;
  onCreateEmptyStack: () => void;
  onAutoFillStack: () => void;
  onDropPaddle: (stackId: string, playerId: string) => void;
  onOpenSwap: (item: QueueItem, player: Player) => void;
  onReorder: (orderedItemIds: string[]) => void;
  onLoadStackToCourt: (courtId: string, queueItemId: string) => void;
  onRemoveItem: (queueItemId: string) => void;
}

function GenderDot({ gender }: { gender: Player['gender'] }) {
  return (
    <span
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9px] font-bold ${
        gender === 'FEMALE'
          ? 'bg-rose-100 text-rose-800'
          : 'bg-sky-100 text-sky-800'
      }`}
    >
      {gender === 'FEMALE' ? 'F' : 'M'}
    </span>
  );
}

export function PaddleStackPanel({
  sportId,
  levelScale,
  queueItems,
  courts,
  playersById,
  waitingCandidates,
  selectedBand,
  onSelectBand,
  selectedFormat,
  onSelectFormat,
  activeStackId,
  onSelectActiveStackId,
  isCompleted,
  isBusy,
  onCreateEmptyStack,
  onAutoFillStack,
  onDropPaddle,
  onOpenSwap,
  onReorder,
  onLoadStackToCourt,
  onRemoveItem,
}: PaddleStackPanelProps) {
  const presets = useMemo(() => getSkillBandPresets(levelScale), [levelScale]);
  const [slotPicker, setSlotPicker] = useState<{
    stackId: string;
    slotIndex: number;
  } | null>(null);
  const [courtPickerItemId, setCourtPickerItemId] = useState<string | null>(null);

  const orderedStacks = useMemo(
    () =>
      queueItems
        .filter((item) => item.status === 'queued')
        .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt),
    [queueItems],
  );

  const openCourts = useMemo(
    () =>
      courts
        .filter((court) => court.activeMatchId === null)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [courts],
  );

  const isPickleball = sportId === 'pickleball';
  const accentButton = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';
  const activeTargetCard = isPickleball
    ? 'border-orange-500 bg-orange-50/40 ring-2 ring-orange-500/20'
    : 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20';
  const fillButtonActive = isPickleball
    ? 'border-orange-700 bg-orange-700 text-white'
    : 'border-badminton bg-badminton text-zinc-950';
  const emptySlotOpen = isPickleball
    ? 'border-orange-600 bg-orange-100/70 text-orange-950'
    : 'border-emerald-600 bg-emerald-100/70 text-emerald-950';
  const emptySlotIdle = isPickleball
    ? 'border-zinc-300 bg-white/70 text-ink-subtle hover:border-orange-500 hover:bg-orange-50/50 hover:text-orange-900'
    : 'border-zinc-300 bg-white/70 text-ink-subtle hover:border-emerald-500 hover:bg-emerald-50/50 hover:text-emerald-900';
  const slotPickerBorder = isPickleball
    ? 'border-orange-200'
    : 'border-emerald-200';

  function moveStack(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= orderedStacks.length) {
      return;
    }
    const ids = orderedStacks.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIndex, 0, moved);
    onReorder(ids);
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
      {/* Header */}
      <div className="space-y-3 border-b border-canvas-border px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight text-ink">
              Paddle Stacks
            </h2>
            <span className="rounded-full border border-canvas-border bg-canvas px-2 py-0.5 text-xs font-bold tabular-nums text-ink">
              {orderedStacks.length}
            </span>
          </div>

          {!isCompleted && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-canvas-border bg-canvas p-0.5">
                {(['doubles', 'singles'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => onSelectFormat(fmt)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                      selectedFormat === fmt
                        ? 'bg-white text-ink shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {fmt === 'doubles' ? '4-Slot' : '2-Slot'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onCreateEmptyStack}
                disabled={isBusy}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-canvas-border bg-white px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:bg-canvas disabled:opacity-55"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Stack</span>
              </button>
              <button
                type="button"
                onClick={onAutoFillStack}
                disabled={isBusy}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-55 ${accentButton}`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Auto-Fill Stack</span>
              </button>
            </div>
          )}
        </div>

        {/* Band Preset Selector */}
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((band) => {
            const active =
              selectedBand.minTier === band.minTier &&
              selectedBand.maxTier === band.maxTier;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => onSelectBand(band)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-ink bg-stage text-white'
                    : 'border-canvas-border bg-canvas text-ink-muted hover:border-zinc-400 hover:text-ink'
                }`}
              >
                {band.minTier === 1 && band.maxTier === 7
                  ? 'Mix'
                  : `${formatLevelLabel(band.minTier, true)}–${formatLevelLabel(band.maxTier, true)}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stack Rack Cards */}
      <div className="space-y-3 p-4 sm:p-5">
        {orderedStacks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-canvas-border bg-canvas px-6 py-12 text-center">
            <Layers
              className="mx-auto h-7 w-7 text-ink-subtle"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-sm font-bold text-ink">
              No paddle stacks yet
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Click <strong>New Stack</strong> to build a 4-paddle rack from
              the bench, or <strong>Auto-Fill Stack</strong> for an instant
              fair group.
            </p>
          </div>
        ) : (
          orderedStacks.map((stack, index) => {
            const required = getRequiredPlayerCount(stack.format);
            const allPlayerIds = [...stack.teamAPlayerIds, ...stack.teamBPlayerIds];
            const ready = isStackReady(stack);
            const isActiveTarget = activeStackId === stack.id && !ready;
            const matchingOpenCourts = openCourts.filter(
              (court) => court.format === stack.format,
            );
            const showCourtPicker = courtPickerItemId === stack.id;

            const compatibleCandidates = waitingCandidates
              .map((entry) => ({
                ...entry,
                compatible:
                  entry.level !== null &&
                  isLevelInBand(
                    entry.level,
                    stack.skillBandMin,
                    stack.skillBandMax,
                  ),
              }))
              .sort((a, b) => Number(b.compatible) - Number(a.compatible));

            return (
              <article
                key={stack.id}
                className={`overflow-hidden rounded-2xl border p-3.5 transition-colors ${
                  ready
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : isActiveTarget
                      ? activeTargetCard
                      : 'border-canvas-border bg-canvas'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-lg bg-stage px-1.5 text-xs font-bold tabular-nums text-white">
                      #{index + 1}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                        ready
                          ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                          : 'border-amber-300 bg-amber-100 text-amber-900'
                      }`}
                    >
                      {ready
                        ? `READY (${allPlayerIds.length}/${required})`
                        : `FILLING (${allPlayerIds.length}/${required})`}
                    </span>
                    <span className="rounded-md border border-canvas-border bg-white px-2 py-0.5 text-[11px] font-semibold text-ink">
                      {stack.skillBandLabel}
                    </span>
                  </div>

                  {!isCompleted && (
                    <div className="flex items-center gap-1">
                      {!ready && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectActiveStackId(
                              isActiveTarget ? null : stack.id,
                            )
                          }
                          className={`mr-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            isActiveTarget
                              ? fillButtonActive
                              : 'border-canvas-border bg-white text-ink-muted hover:text-ink'
                          }`}
                        >
                          {isActiveTarget ? 'Filling' : 'Fill'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => moveStack(index, -1)}
                        disabled={isBusy || index === 0}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted hover:text-ink disabled:opacity-35"
                        aria-label={`Move stack ${index + 1} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStack(index, 1)}
                        disabled={isBusy || index === orderedStacks.length - 1}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted hover:text-ink disabled:opacity-35"
                        aria-label={`Move stack ${index + 1} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(stack.id)}
                        disabled={isBusy}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-35"
                        aria-label={`Remove stack ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Visual 4-slot / 2-slot Paddle Rack */}
                <div
                  className={`grid gap-2 ${
                    required === 4
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : 'grid-cols-2'
                  }`}
                >
                  {Array.from({ length: required }).map((_, slotIdx) => {
                    const playerId = allPlayerIds[slotIdx];
                    const player = playerId ? playersById.get(playerId) : null;
                    if (player) {
                      const rawLevel = player.sportLevels[sportId];
                      const levelLabel =
                        rawLevel !== undefined
                          ? formatLevelLabel(
                              normalizeLevelForScale(rawLevel, levelScale),
                              true,
                            )
                          : '—';

                      return (
                        <button
                          key={player.id}
                          type="button"
                          disabled={isCompleted || isBusy}
                          onClick={() => onOpenSwap(stack, player)}
                          title={`Swap or pull ${player.name}'s paddle`}
                          className="group flex min-h-[76px] flex-col justify-between rounded-xl border border-canvas-border bg-white p-2.5 text-left shadow-sm transition-colors hover:border-ink disabled:cursor-default"
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <GenderDot gender={player.gender} />
                            <span className="rounded border border-canvas-border bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                              {levelLabel}
                            </span>
                          </div>
                          <div className="flex w-full items-end justify-between gap-1 pt-2">
                            <span className="truncate text-xs font-bold text-ink">
                              {player.name}
                            </span>
                            {!isCompleted && (
                              <ArrowLeftRight
                                className="h-3 w-3 shrink-0 text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </button>
                      );
                    }

                    const isSlotPickerOpen =
                      slotPicker?.stackId === stack.id &&
                      slotPicker?.slotIndex === slotIdx;

                    return (
                      <button
                        key={`empty-${slotIdx}`}
                        type="button"
                        disabled={isCompleted || isBusy}
                        onClick={() => {
                          onSelectActiveStackId(stack.id);
                          setSlotPicker(
                            isSlotPickerOpen
                              ? null
                              : { stackId: stack.id, slotIndex: slotIdx },
                          );
                        }}
                        className={`flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-2 text-center transition-colors disabled:opacity-50 ${
                          isSlotPickerOpen ? emptySlotOpen : emptySlotIdle
                        }`}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span className="text-[11px] font-semibold">
                          Slot {slotIdx + 1}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Waiting Player Drop Picker when an empty slot is clicked */}
                {slotPicker?.stackId === stack.id && !ready && !isCompleted && (
                  <div className={`mt-3 space-y-2 rounded-xl border bg-white p-3 ${slotPickerBorder}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-ink">
                        Drop a waiting player into Stack #{index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSlotPicker(null)}
                        className="rounded p-1 text-ink-muted hover:text-ink"
                        aria-label="Close player picker"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {compatibleCandidates.length === 0 ? (
                      <p className="text-xs text-ink-muted">
                        No active waiting players available right now.
                      </p>
                    ) : (
                      <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto">
                        {compatibleCandidates.map((entry) => (
                          <button
                            key={entry.player.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setSlotPicker(null);
                              onDropPaddle(stack.id, entry.player.id);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              entry.compatible
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
                                : 'border-canvas-border bg-canvas text-ink hover:bg-zinc-200'
                            }`}
                          >
                            <GenderDot gender={entry.player.gender} />
                            <span>{entry.player.name}</span>
                            <span className="text-[10px] opacity-75">
                              {entry.level !== null
                                ? formatLevelLabel(
                                    normalizeLevelForScale(
                                      entry.level,
                                      levelScale,
                                    ),
                                    true,
                                  )
                                : '—'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Load Stack footer */}
                {!isCompleted && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-canvas-border/80 pt-3">
                    <span className="text-[11px] font-medium text-ink-muted">
                      {ready
                        ? 'Teams auto-balance by skill level on court load'
                        : 'Click an empty slot or use + Stack in Waiting Pool'}
                    </span>

                    {!ready ? null : matchingOpenCourts.length === 0 ? (
                      <span className="text-xs font-medium text-ink-subtle">
                        No open {stack.format} court
                      </span>
                    ) : matchingOpenCourts.length === 1 ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onLoadStackToCourt(matchingOpenCourts[0].id, stack.id)
                        }
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-50 ${accentButton}`}
                      >
                        <span>Load {matchingOpenCourts[0].name}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : showCourtPicker ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {matchingOpenCourts.map((court) => (
                          <button
                            key={court.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setCourtPickerItemId(null);
                              onLoadStackToCourt(court.id, stack.id);
                            }}
                            className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold ${accentButton}`}
                          >
                            {court.name}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setCourtPickerItemId(null)}
                          className="min-h-[34px] rounded-lg border border-canvas-border bg-white px-2.5 py-1 text-xs font-semibold text-ink-muted"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setCourtPickerItemId(stack.id)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-50 ${accentButton}`}
                      >
                        <span>Load Stack</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}

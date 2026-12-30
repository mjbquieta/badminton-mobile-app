'use client';

import {
  formatLevelLabel,
  getRequiredPlayerCount,
  getSkillBandPresets,
  getVisibleSkillTiers,
  isLevelInBand,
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
  ArrowUp,
  ListChecks,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';

export interface QueuePanelProps {
  sportId: SportId;
  levelScale: LevelScale;
  defaultFormat: MatchFormat;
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
  isCompleted: boolean;
  isBusy: boolean;
  onSuggestMatch: () => void;
  onCreateManualMatch: (payload: {
    format: MatchFormat;
    skillBandLabel: string;
    skillBandMin: SkillTier;
    skillBandMax: SkillTier;
    teamAPlayerIds: string[];
    teamBPlayerIds: string[];
  }) => Promise<void>;
  onOpenSwap: (item: QueueItem, player: Player) => void;
  onReorder: (orderedItemIds: string[]) => void;
  onSendToCourt: (courtId: string, queueItemId: string) => void;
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

export function QueuePanel({
  sportId,
  levelScale,
  defaultFormat,
  queueItems,
  courts,
  playersById,
  waitingCandidates,
  selectedBand,
  onSelectBand,
  selectedFormat,
  onSelectFormat,
  isCompleted,
  isBusy,
  onSuggestMatch,
  onCreateManualMatch,
  onOpenSwap,
  onReorder,
  onSendToCourt,
  onRemoveItem,
}: QueuePanelProps) {
  const presets = useMemo(() => getSkillBandPresets(levelScale), [levelScale]);
  const visibleTiers = useMemo(
    () => getVisibleSkillTiers(levelScale),
    [levelScale],
  );

  const [customRangeOpen, setCustomRangeOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderFormat, setBuilderFormat] = useState<MatchFormat>(defaultFormat);
  const [teamAIds, setTeamAIds] = useState<string[]>([]);
  const [teamBIds, setTeamBIds] = useState<string[]>([]);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [courtPickerItemId, setCourtPickerItemId] = useState<string | null>(null);

  const isPickleball = sportId === 'pickleball';
  const orderedItems = useMemo(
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

  const sideCapacity = getRequiredPlayerCount(builderFormat) / 2;

  const accentButton = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';

  function handleCustomBandChange(nextMin: SkillTier, nextMax: SkillTier) {
    const safeMin = nextMin <= nextMax ? nextMin : nextMax;
    const safeMax = nextMin <= nextMax ? nextMax : nextMin;
    const label =
      safeMin === 1 && safeMax === 7
        ? 'Mix (All Tiers)'
        : safeMin === safeMax
          ? formatLevelLabel(safeMin, false)
          : `${formatLevelLabel(safeMin, true)} – ${formatLevelLabel(safeMax, true)}`;
    onSelectBand({
      id: `custom-${safeMin}-${safeMax}`,
      label,
      minTier: safeMin,
      maxTier: safeMax,
    });
  }

  function moveItem(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= orderedItems.length) {
      return;
    }
    const ids = orderedItems.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(targetIndex, 0, moved);
    onReorder(ids);
  }

  function toggleBuilderPlayer(playerId: string, team: 'A' | 'B') {
    setBuilderError(null);
    if (team === 'A') {
      if (teamAIds.includes(playerId)) {
        setTeamAIds((prev) => prev.filter((id) => id !== playerId));
        return;
      }
      setTeamBIds((prev) => prev.filter((id) => id !== playerId));
      if (teamAIds.length < sideCapacity) {
        setTeamAIds((prev) => [...prev, playerId]);
      }
    } else {
      if (teamBIds.includes(playerId)) {
        setTeamBIds((prev) => prev.filter((id) => id !== playerId));
        return;
      }
      setTeamAIds((prev) => prev.filter((id) => id !== playerId));
      if (teamBIds.length < sideCapacity) {
        setTeamBIds((prev) => [...prev, playerId]);
      }
    }
  }

  async function handleBuilderSubmit() {
    if (teamAIds.length !== sideCapacity || teamBIds.length !== sideCapacity) {
      setBuilderError(
        `Pick ${sideCapacity} player(s) for Team A and ${sideCapacity} for Team B.`,
      );
      return;
    }
    setBuilderError(null);
    try {
      await onCreateManualMatch({
        format: builderFormat,
        skillBandLabel: selectedBand.label,
        skillBandMin: selectedBand.minTier,
        skillBandMax: selectedBand.maxTier,
        teamAPlayerIds: teamAIds,
        teamBPlayerIds: teamBIds,
      });
      setTeamAIds([]);
      setTeamBIds([]);
      setBuilderOpen(false);
    } catch (error) {
      setBuilderError(
        error instanceof Error ? error.message : 'Failed to create match.',
      );
    }
  }

  function renderPlayerChip(item: QueueItem, playerId: string) {
    const player = playersById.get(playerId);
    if (!player) {
      return (
        <span
          key={playerId}
          className="inline-flex items-center rounded-lg border border-dashed border-canvas-border bg-canvas px-2.5 py-1.5 text-xs text-ink-subtle"
        >
          Unknown player
        </span>
      );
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
      <button
        key={playerId}
        type="button"
        disabled={isCompleted || isBusy}
        onClick={() => onOpenSwap(item, player)}
        title={`Swap or defer ${player.name}`}
        className="group flex w-full items-center justify-between gap-2 rounded-xl border border-canvas-border bg-white px-2.5 py-2 text-left transition-colors hover:border-ink hover:bg-canvas disabled:cursor-default disabled:opacity-75"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GenderDot gender={player.gender} />
          <span className="truncate text-xs font-bold text-ink sm:text-sm">
            {player.name}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="rounded border border-canvas-border bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
            {levelLabel}
          </span>
          {!isCompleted && (
            <ArrowLeftRight
              className="h-3 w-3 text-ink-subtle opacity-0 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          )}
        </div>
      </button>
    );
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
      {/* Header & Skill-Band Controls */}
      <div className="space-y-3 border-b border-canvas-border px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-ink-muted" aria-hidden="true" />
            <h2 className="text-base font-bold tracking-tight text-ink">
              Up Next Queue
            </h2>
            <span className="rounded-full border border-canvas-border bg-canvas px-2 py-0.5 text-xs font-bold tabular-nums text-ink">
              {orderedItems.length}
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
                    {fmt === 'doubles' ? '2v2' : '1v1'}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onSuggestMatch}
                disabled={isBusy}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-55 ${accentButton}`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Auto-Suggest Match</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBuilderError(null);
                  setBuilderFormat(selectedFormat);
                  setTeamAIds([]);
                  setTeamBIds([]);
                  setBuilderOpen((open) => !open);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  builderOpen
                    ? 'border-ink bg-stage text-white'
                    : 'border-canvas-border bg-white text-ink hover:bg-canvas'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Build Custom Match</span>
              </button>
            </div>
          )}
        </div>

        {/* Band Preset Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {presets.map((band) => {
            const active =
              selectedBand.minTier === band.minTier &&
              selectedBand.maxTier === band.maxTier &&
              !selectedBand.id.startsWith('custom-');
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => {
                  setCustomRangeOpen(false);
                  onSelectBand(band);
                }}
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
          <button
            type="button"
            onClick={() => setCustomRangeOpen((open) => !open)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              customRangeOpen || selectedBand.id.startsWith('custom-')
                ? 'border-ink bg-stage text-white'
                : 'border-dashed border-canvas-border bg-white text-ink-muted hover:border-zinc-400 hover:text-ink'
            }`}
          >
            Custom range
          </button>
        </div>

        {customRangeOpen && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-canvas-border bg-canvas px-3 py-2.5 text-xs">
            <span className="font-semibold text-ink-muted">Min tier:</span>
            <select
              value={selectedBand.minTier}
              onChange={(event) =>
                handleCustomBandChange(
                  Number(event.target.value) as SkillTier,
                  selectedBand.maxTier,
                )
              }
              aria-label="Minimum skill tier"
              className="rounded-lg border border-canvas-border bg-white px-2 py-1 font-semibold text-ink"
            >
              {visibleTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {formatLevelLabel(tier, false)}
                </option>
              ))}
            </select>
            <span className="font-semibold text-ink-muted">Max tier:</span>
            <select
              value={selectedBand.maxTier}
              onChange={(event) =>
                handleCustomBandChange(
                  selectedBand.minTier,
                  Number(event.target.value) as SkillTier,
                )
              }
              aria-label="Maximum skill tier"
              className="rounded-lg border border-canvas-border bg-white px-2 py-1 font-semibold text-ink"
            >
              {visibleTiers.map((tier) => (
                <option key={tier} value={tier}>
                  {formatLevelLabel(tier, false)}
                </option>
              ))}
            </select>
            <span className="ml-auto font-medium text-ink-subtle">
              Active band: <strong className="text-ink">{selectedBand.label}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Inline Custom Match Builder */}
      {builderOpen && !isCompleted && (
        <div className="space-y-3 border-b border-canvas-border bg-canvas p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink">Build Custom Match</h3>
              <p className="text-xs text-ink-muted">
                Band: {selectedBand.label} · Select {sideCapacity} per side
              </p>
            </div>
            <div className="flex items-center gap-2">
              {(['doubles', 'singles'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => {
                    setBuilderFormat(fmt);
                    setTeamAIds([]);
                    setTeamBIds([]);
                    setBuilderError(null);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                    builderFormat === fmt
                      ? 'border-ink bg-stage text-white'
                      : 'border-canvas-border bg-white text-ink-muted'
                  }`}
                >
                  {fmt === 'doubles' ? 'Doubles (2v2)' : 'Singles (1v1)'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-lg border border-canvas-border bg-white p-1.5 text-ink-muted hover:text-ink"
                aria-label="Close custom match builder"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-canvas-border bg-white p-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Team A ({teamAIds.length}/{sideCapacity})
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {teamAIds.length === 0 ? (
                  <span className="text-xs text-ink-subtle">Pick players below</span>
                ) : (
                  teamAIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleBuilderPlayer(id, 'A')}
                      className="inline-flex items-center gap-1 rounded-lg bg-stage px-2 py-1 text-xs font-bold text-white"
                    >
                      <span>{playersById.get(id)?.name ?? id}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))
                )}
              </div>
            </div>
            <div className="rounded-xl border border-canvas-border bg-white p-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Team B ({teamBIds.length}/{sideCapacity})
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {teamBIds.length === 0 ? (
                  <span className="text-xs text-ink-subtle">Pick players below</span>
                ) : (
                  teamBIds.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleBuilderPlayer(id, 'B')}
                      className="inline-flex items-center gap-1 rounded-lg bg-stage px-2 py-1 text-xs font-bold text-white"
                    >
                      <span>{playersById.get(id)?.name ?? id}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-canvas-border bg-white p-2">
            {waitingCandidates.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-muted">
                No waiting players available.
              </p>
            ) : (
              waitingCandidates.map(({ player, level, sessionPlayer }) => {
                const inA = teamAIds.includes(player.id);
                const inB = teamBIds.includes(player.id);
                const fits =
                  level !== null &&
                  isLevelInBand(
                    level,
                    selectedBand.minTier,
                    selectedBand.maxTier,
                  );
                return (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                      fits ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GenderDot gender={player.gender} />
                      <span className="truncate font-semibold text-ink">
                        {player.name}
                      </span>
                      <span className="rounded border border-canvas-border bg-canvas px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                        {level !== null
                          ? formatLevelLabel(
                              normalizeLevelForScale(level, levelScale),
                              true,
                            )
                          : '—'}
                      </span>
                      <span className="text-[10px] text-ink-subtle tabular-nums">
                        {sessionPlayer.gamesPlayed}G
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleBuilderPlayer(player.id, 'A')}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                          inA
                            ? 'border-ink bg-stage text-white'
                            : 'border-canvas-border bg-white text-ink-muted hover:text-ink'
                        }`}
                      >
                        {inA ? '✓ A' : '+ A'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBuilderPlayer(player.id, 'B')}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                          inB
                            ? 'border-ink bg-stage text-white'
                            : 'border-canvas-border bg-white text-ink-muted hover:text-ink'
                        }`}
                      >
                        {inB ? '✓ B' : '+ B'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {builderError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {builderError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBuilderOpen(false)}
              className="min-h-[38px] rounded-xl border border-canvas-border bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-muted hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleBuilderSubmit}
              disabled={
                isBusy ||
                teamAIds.length !== sideCapacity ||
                teamBIds.length !== sideCapacity
              }
              className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-45 ${accentButton}`}
            >
              Queue Custom Match
            </button>
          </div>
        </div>
      )}

      {/* Ordered Queue Cards */}
      <div className="space-y-3 p-4 sm:p-5">
        {orderedItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-canvas-border bg-canvas px-6 py-12 text-center">
            <ListChecks
              className="mx-auto h-7 w-7 text-ink-subtle"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-sm font-bold text-ink">
              Queue is empty
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Pick a skill band above and click{' '}
              <strong>Auto-Suggest Match</strong> or{' '}
              <strong>Build Custom Match</strong>.
            </p>
          </div>
        ) : (
          orderedItems.map((item, index) => {
            const matchingOpenCourts = openCourts.filter(
              (court) => court.format === item.format,
            );
            const showPicker = courtPickerItemId === item.id;

            return (
              <article
                key={item.id}
                className="overflow-hidden rounded-2xl border border-canvas-border bg-canvas p-3.5 transition-shadow hover:shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-lg bg-stage px-1.5 text-xs font-bold tabular-nums text-white">
                      #{index + 1}
                    </span>
                    <span className="rounded-md border border-canvas-border bg-white px-2 py-0.5 text-[11px] font-bold text-ink">
                      {item.skillBandLabel}
                    </span>
                    <span className="rounded-md border border-canvas-border bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-muted">
                      {item.format === 'singles' ? '1v1' : '2v2'}
                    </span>
                    {!isCompleted && (
                      <span className="text-[11px] text-ink-subtle">
                        Tap any player to swap
                      </span>
                    )}
                  </div>

                  {!isCompleted && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveItem(index, -1)}
                        disabled={isBusy || index === 0}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted transition-colors hover:text-ink disabled:opacity-35"
                        aria-label={`Move queue item ${index + 1} up`}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(index, 1)}
                        disabled={isBusy || index === orderedItems.length - 1}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted transition-colors hover:text-ink disabled:opacity-35"
                        aria-label={`Move queue item ${index + 1} down`}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        disabled={isBusy}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-canvas-border bg-white text-ink-muted transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-35"
                        aria-label={`Remove queue item ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Teams grid */}
                <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
                  <div className="space-y-1.5">
                    {item.teamAPlayerIds.map((playerId) =>
                      renderPlayerChip(item, playerId),
                    )}
                  </div>
                  <span className="text-center text-[10px] font-black uppercase tracking-widest text-ink-subtle">
                    VS
                  </span>
                  <div className="space-y-1.5">
                    {item.teamBPlayerIds.map((playerId) =>
                      renderPlayerChip(item, playerId),
                    )}
                  </div>
                </div>

                {/* Send to Court footer */}
                {!isCompleted && (
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-canvas-border/80 pt-3">
                    {matchingOpenCourts.length === 0 ? (
                      <span className="text-xs font-medium text-ink-subtle">
                        No open {item.format} court right now
                      </span>
                    ) : matchingOpenCourts.length === 1 ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onSendToCourt(matchingOpenCourts[0].id, item.id)
                        }
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-50 ${accentButton}`}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Send to {matchingOpenCourts[0].name}</span>
                      </button>
                    ) : showPicker ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-ink-muted">
                          Choose court:
                        </span>
                        {matchingOpenCourts.map((court) => (
                          <button
                            key={court.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setCourtPickerItemId(null);
                              onSendToCourt(court.id, item.id);
                            }}
                            className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${accentButton}`}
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
                        onClick={() => setCourtPickerItemId(item.id)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-bold shadow-sm transition-colors disabled:opacity-50 ${accentButton}`}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>Send to Court</span>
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

'use client';

import { formatLevelLabel, normalizeLevelForScale } from '@matchly/core';
import type {
  LevelScale,
  MatchFormat,
  SkillTier,
  SportId,
} from '@matchly/types';
import { Check, Pin, Play } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { SportCourtSvg } from './SportCourtSvg';

/** Player chip payload compatible with both MatchRecord and LiveDisplayCourt snapshots. */
export interface CourtCardPlayer {
  id: string;
  name: string;
  level: SkillTier | null;
}

/** Active match view compatible with both QM Control Desk and Live TV Display. */
export interface CourtCardActiveMatch {
  id: string;
  format: MatchFormat;
  teamA: CourtCardPlayer[];
  teamB: CourtCardPlayer[];
  startedAt: number;
}

/** Court metadata compatible with both `SessionCourt` and `LiveDisplayCourt`. */
export interface CourtCardCourt {
  id: string;
  name: string;
  format: MatchFormat;
  skillBandMin: SkillTier | null;
  skillBandMax: SkillTier | null;
}

export interface CourtCardProps {
  sportId: SportId;
  levelScale?: LevelScale;
  court: CourtCardCourt;
  activeMatch?: CourtCardActiveMatch | null;
  nextQueueLabel?: string | null;
  onStartNext?: () => void;
  onFinish?: () => void;
  /** Hides QueueMaster controls for the public Live TV Display. */
  readOnly?: boolean;
  /** Slightly scales typography and padding for 10-foot TV viewing distance. */
  large?: boolean;
  /** Disables action buttons while a court mutation is in flight. */
  isBusy?: boolean;
  /** Optional deterministic timestamp override for SSR or unit tests. */
  nowMs?: number;
  className?: string;
}

/** Format elapsed match time as `MM:SS`, clamping negative skew to `00:00`. */
export function formatElapsedTimer(startedAt: number, nowMs: number): string {
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - startedAt) / 1000));
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatSkillBandPin(
  min: SkillTier | null,
  max: SkillTier | null,
  levelScale: LevelScale,
): string | null {
  if (min === null || max === null) {
    return null;
  }
  if (min === 1 && max === 7) {
    return 'Mix';
  }
  const displayMin = normalizeLevelForScale(min, levelScale);
  const displayMax = normalizeLevelForScale(max, levelScale);
  if (displayMin === displayMax) {
    return formatLevelLabel(displayMin, true);
  }
  return `${formatLevelLabel(displayMin, true)}–${formatLevelLabel(displayMax, true)}`;
}

function PlayerCourtPill({
  player,
  sportId,
  levelScale,
  large,
}: {
  player: CourtCardPlayer;
  sportId: SportId;
  levelScale: LevelScale;
  large: boolean;
}) {
  const badgeClasses =
    sportId === 'pickleball'
      ? 'bg-orange-500/20 text-orange-200 border-orange-400/30'
      : sportId === 'badminton'
        ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
        : 'bg-white/15 text-zinc-200 border-white/20';

  const levelLabel =
    player.level === null
      ? null
      : formatLevelLabel(normalizeLevelForScale(player.level, levelScale), true);

  return (
    <div
      className={`flex max-w-full items-center justify-between gap-2 rounded-xl border border-white/20 bg-zinc-950/80 text-white shadow-md backdrop-blur-sm ${
        large ? 'px-3.5 py-2' : 'px-2.5 py-1.5'
      }`}
    >
      <span
        className={`truncate font-semibold tracking-tight ${
          large ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
        }`}
        title={player.name}
      >
        {player.name}
      </span>
      {levelLabel !== null ? (
        <span
          className={`shrink-0 rounded-md border font-bold leading-none ${badgeClasses} ${
            large ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[10px]'
          }`}
        >
          {levelLabel}
        </span>
      ) : (
        <span
          className={`shrink-0 rounded-md border border-white/10 bg-white/5 font-semibold leading-none text-zinc-400 ${
            large ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[10px]'
          }`}
        >
          —
        </span>
      )}
    </div>
  );
}

/**
 * Reusable dark-stage Court Card rendered on both the QM Control Desk (`/sessions/[id]`)
 * and the zero-login Live TV Display (`/live/[shareCode]`).
 */
export function CourtCard({
  sportId,
  levelScale = '7-tier',
  court,
  activeMatch = null,
  nextQueueLabel = null,
  onStartNext,
  onFinish,
  readOnly = false,
  large = false,
  isBusy = false,
  nowMs,
  className = '',
}: CourtCardProps) {
  const activeMatchId = activeMatch?.id ?? null;
  const activeMatchStartedAt = activeMatch?.startedAt ?? null;
  const [liveNow, setLiveNow] = useState<number>(() => nowMs ?? Date.now());

  useEffect(() => {
    if (activeMatchId === null || activeMatchStartedAt === null || nowMs !== undefined) {
      return;
    }
    setLiveNow(Date.now());
    const intervalId = window.setInterval(() => {
      setLiveNow(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [activeMatchId, activeMatchStartedAt, nowMs]);

  const effectiveNow = nowMs ?? liveNow;
  const bandPinLabel = formatSkillBandPin(
    court.skillBandMin,
    court.skillBandMax,
    levelScale,
  );
  const displayFormat = activeMatch?.format ?? court.format;
  const isPickleball = sportId === 'pickleball';
  const isBadminton = sportId === 'badminton';

  const topAccentClass = isPickleball
    ? 'bg-pickleball'
    : isBadminton
      ? 'bg-badminton'
      : 'bg-zinc-400';

  const liveDotClass = isPickleball ? 'bg-pickleball-light' : 'bg-badminton';

  const openCtaClasses = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800 shadow-lg shadow-orange-950/50'
    : isBadminton
      ? 'bg-badminton text-zinc-950 hover:bg-emerald-400 shadow-lg shadow-emerald-950/50'
      : 'bg-white text-zinc-950 hover:bg-zinc-200 shadow-lg';

  const defaultOpenCtaLabel = isPickleball
    ? 'Load Stack #1 →'
    : 'Start Queue #1 →';

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-2xl border border-stage-border bg-stage-card text-white shadow-stage ${className}`}
      data-court-id={court.id}
    >
      <div className={`h-1 w-full ${activeMatch ? topAccentClass : 'bg-stage-border'}`} />

      {/* Header */}
      <header
        className={`flex items-center justify-between gap-2 border-b border-stage-border/80 ${
          large ? 'px-5 py-3.5' : 'px-4 py-3'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <h3
            className={`truncate font-bold tracking-tight text-white ${
              large ? 'text-xl' : 'text-base'
            }`}
          >
            {court.name}
          </h3>
          <span
            className={`shrink-0 rounded-md border border-white/10 bg-white/5 font-medium uppercase tracking-wide text-zinc-300 ${
              large ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[10px]'
            }`}
          >
            {displayFormat === 'singles' ? '1v1' : '2v2'}
          </span>
          {bandPinLabel && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-white/15 bg-zinc-900/80 font-medium text-zinc-200 ${
                large ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[10px]'
              }`}
              title={`Pinned skill band: ${bandPinLabel}`}
            >
              <Pin className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
              <span>{bandPinLabel}</span>
            </span>
          )}
        </div>

        {activeMatch ? (
          <div
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/15 bg-zinc-950/70 font-mono font-semibold tabular-nums text-white ${
              large ? 'px-3 py-1 text-base' : 'px-2.5 py-0.5 text-xs'
            }`}
            aria-label="Elapsed match time"
          >
            <span
              className={`h-2 w-2 rounded-full ${liveDotClass}`}
              aria-hidden="true"
            />
            <span suppressHydrationWarning>
              {formatElapsedTimer(activeMatch.startedAt, effectiveNow)}
            </span>
          </div>
        ) : (
          <span
            className={`shrink-0 rounded-full border border-white/10 bg-white/5 font-semibold uppercase tracking-wide text-zinc-400 ${
              large ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[10px]'
            }`}
          >
            Open
          </span>
        )}
      </header>

      {/* Authentic top-down SVG court canvas */}
      <div className="relative aspect-[2/1] w-full overflow-hidden bg-stage p-2.5 sm:p-3">
        <div className="relative h-full w-full">
          <SportCourtSvg
            sportId={sportId}
            dimmed={!activeMatch}
            className="block h-full w-full"
          />

          {activeMatch ? (
            <div className="pointer-events-none absolute inset-0 grid grid-cols-2 items-center gap-[10%] px-[7%] py-[9%]">
              <div className="flex min-w-0 flex-col justify-center gap-2">
                {activeMatch.teamA.map((player) => (
                  <PlayerCourtPill
                    key={player.id}
                    player={player}
                    sportId={sportId}
                    levelScale={levelScale}
                    large={large}
                  />
                ))}
              </div>
              <div className="flex min-w-0 flex-col justify-center gap-2">
                {activeMatch.teamB.map((player) => (
                  <PlayerCourtPill
                    key={player.id}
                    player={player}
                    sportId={sportId}
                    levelScale={levelScale}
                    large={large}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-4">
              {!readOnly && onStartNext ? (
                <button
                  type="button"
                  onClick={onStartNext}
                  disabled={isBusy}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${openCtaClasses}`}
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{nextQueueLabel || defaultOpenCtaLabel}</span>
                </button>
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-center">
                  <span
                    className={`rounded-xl border border-white/15 bg-zinc-950/75 font-semibold tracking-tight text-zinc-200 backdrop-blur-sm ${
                      large ? 'px-4 py-2 text-base' : 'px-3.5 py-1.5 text-xs'
                    }`}
                  >
                    Court Open
                  </span>
                  {nextQueueLabel && (
                    <span
                      className={`max-w-[260px] truncate rounded-md bg-zinc-950/60 px-2.5 py-0.5 text-zinc-300 ${
                        large ? 'text-sm' : 'text-[11px]'
                      }`}
                    >
                      {nextQueueLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* QM action footer (hidden in readOnly Live TV mode) */}
      {!readOnly && (
        <footer className="flex min-h-[58px] items-center justify-between gap-3 border-t border-stage-border/80 bg-zinc-900/50 px-4 py-2.5">
          {activeMatch ? (
            <>
              <span className="truncate text-xs font-medium text-zinc-400">
                Match in progress
              </span>
              <button
                type="button"
                onClick={onFinish}
                disabled={isBusy || !onFinish}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>Finish Match</span>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <span className="truncate text-xs font-medium text-zinc-400">
              {nextQueueLabel
                ? `Ready: ${nextQueueLabel.replace(/\s*→$/, '')}`
                : 'Waiting for next match assignment'}
            </span>
          )}
        </footer>
      )}
    </article>
  );
}

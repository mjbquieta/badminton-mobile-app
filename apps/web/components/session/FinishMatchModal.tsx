'use client';

import {
  formatLevelLabel,
  getSportDefinition,
  normalizeLevelForScale,
} from '@matchly/core';
import type {
  LevelScale,
  MatchRecord,
  SessionCourt,
  SportId,
} from '@matchly/types';
import { AlertCircle, Check, Trophy, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';

export interface FinishMatchModalProps {
  open: boolean;
  onClose: () => void;
  sportId: SportId;
  levelScale?: LevelScale;
  court: SessionCourt | null;
  match: MatchRecord | null;
  isBusy: boolean;
  onConfirm: (payload: {
    scoreA: number | null;
    scoreB: number | null;
    winner: 'A' | 'B' | null;
  }) => Promise<void>;
}

export function FinishMatchModal({
  open,
  onClose,
  sportId,
  levelScale = '7-tier',
  court,
  match,
  isBusy,
  onConfirm,
}: FinishMatchModalProps) {
  const [scoreAInput, setScoreAInput] = useState('');
  const [scoreBInput, setScoreBInput] = useState('');
  const [winner, setWinner] = useState<'A' | 'B' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setScoreAInput('');
    setScoreBInput('');
    setWinner(null);
    setError(null);
  }, [open, court?.id, match?.id]);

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

  if (!open || !court || !match) {
    return null;
  }

  const sportDef = getSportDefinition(sportId);
  const targetScore = sportDef.defaultTargetScore;
  const isPickleball = sportId === 'pickleball';

  const confirmButtonClass = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';

  function parseOptionalScore(raw: string, label: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) {
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 999) {
      throw new Error(`${label} must be a whole number between 0 and 999.`);
    }
    return parsed;
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    let scoreA: number | null;
    let scoreB: number | null;
    try {
      scoreA = parseOptionalScore(scoreAInput, 'Team A score');
      scoreB = parseOptionalScore(scoreBInput, 'Team B score');
    } catch (validationError) {
      setError(
        validationError instanceof Error
          ? validationError.message
          : 'Invalid score.',
      );
      return;
    }

    try {
      await onConfirm({ scoreA, scoreB, winner });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Failed to finish match.',
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="finish-match-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel text-ink shadow-2xl"
      >
        <div
          className={`h-1.5 w-full ${
            isPickleball ? 'bg-pickleball' : 'bg-badminton'
          }`}
        />

        <div className="flex items-start justify-between gap-3 border-b border-canvas-border px-5 py-4">
          <div>
            <h2
              id="finish-match-modal-title"
              className="text-lg font-bold tracking-tight text-ink"
            >
              Finish Match · {court.name}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Scores and winner are optional. Leave blank to free the court
              instantly (typical {sportDef.name} target: {targetScore}).
            </p>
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

        <div className="space-y-5 px-5 py-5">
          {/* Teams matchup summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-canvas-border bg-canvas p-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Team A
              </span>
              <div className="mt-2 space-y-1.5">
                {match.teamA.map((player) => (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-2 text-sm font-semibold text-ink"
                  >
                    <span className="truncate">{player.name}</span>
                    <span className="shrink-0 rounded border border-canvas-border bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                      {player.level === null
                        ? '-'
                        : formatLevelLabel(
                            normalizeLevelForScale(player.level, levelScale),
                            true,
                          )}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <label
                  htmlFor="finish-score-a"
                  className="block text-[11px] font-medium text-ink-muted"
                >
                  Score A (optional)
                </label>
                <input
                  id="finish-score-a"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={999}
                  step={1}
                  placeholder={`e.g. ${targetScore}`}
                  value={scoreAInput}
                  onChange={(event) => setScoreAInput(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-canvas-border bg-white px-3 py-2 text-sm font-semibold tabular-nums text-ink placeholder:font-normal placeholder:text-ink-subtle focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
              </div>
            </div>

            <div className="rounded-xl border border-canvas-border bg-canvas p-3">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Team B
              </span>
              <div className="mt-2 space-y-1.5">
                {match.teamB.map((player) => (
                  <div
                    key={player.id}
                    className="flex items-center justify-between gap-2 text-sm font-semibold text-ink"
                  >
                    <span className="truncate">{player.name}</span>
                    <span className="shrink-0 rounded border border-canvas-border bg-white px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                      {player.level === null
                        ? '-'
                        : formatLevelLabel(
                            normalizeLevelForScale(player.level, levelScale),
                            true,
                          )}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <label
                  htmlFor="finish-score-b"
                  className="block text-[11px] font-medium text-ink-muted"
                >
                  Score B (optional)
                </label>
                <input
                  id="finish-score-b"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={999}
                  step={1}
                  placeholder={`e.g. ${Math.max(0, targetScore - 4)}`}
                  value={scoreBInput}
                  onChange={(event) => setScoreBInput(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-canvas-border bg-white px-3 py-2 text-sm font-semibold tabular-nums text-ink placeholder:font-normal placeholder:text-ink-subtle focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
              </div>
            </div>
          </div>

          {/* Optional winner selector */}
          <div className="space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Trophy className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span>Winner (optional)</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: 'A', label: 'Team A' },
                  { value: 'B', label: 'Team B' },
                  { value: null, label: 'Skip winner' },
                ] as const
              ).map((option) => {
                const selected = winner === option.value;
                return (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => setWinner(option.value)}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
                      selected
                        ? 'border-ink bg-stage text-white shadow-sm'
                        : 'border-canvas-border bg-white text-ink-muted hover:bg-canvas hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-canvas-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="min-h-[44px] rounded-xl border border-canvas-border bg-white px-4 py-2 text-sm font-semibold text-ink-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-bold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${confirmButtonClass}`}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{isBusy ? 'Finishing...' : 'Finish & Free Court'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

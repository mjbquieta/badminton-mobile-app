'use client';

import { formatLevelLabel, normalizeLevelForScale } from '@matchly/core';
import type { LeaderboardEntry } from '@matchly/db';
import type {
  Club,
  MatchRecord,
  QueueSession,
  SkillTier,
  SportDefinition,
  SportId,
} from '@matchly/types';
import { Calendar, Clock, History, Trophy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SportPill } from '@/components/SportPill';

export interface HistoryClientProps {
  club: Club;
  enabledSports: SportDefinition[];
  sessions: QueueSession[];
  initialMatches: MatchRecord[];
  initialLeaderboard: LeaderboardEntry[];
}

type HistoryTab = 'history' | 'leaderboard';
type TimeframeOption = 'all' | '30d';

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function formatDuration(startedAt: number, finishedAt: number | null): string {
  if (!finishedAt || finishedAt <= startedAt) return '—';
  const totalSeconds = Math.round((finishedAt - startedAt) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes === 0) return `${seconds}s`;
  return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
}

function formatCompletedAt(timestamp: number | null): string {
  if (!timestamp) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

function formatSessionLabel(session: QueueSession): string {
  const dateLabel = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(session.startedAt));
  return `${session.name} (${dateLabel})`;
}

export function HistoryClient({
  club,
  enabledSports,
  sessions,
  initialMatches,
  initialLeaderboard,
}: HistoryClientProps) {
  const [activeTab, setActiveTab] = useState<HistoryTab>('history');
  const [sportFilter, setSportFilter] = useState<'all' | SportId>('all');
  const [timeframe, setTimeframe] = useState<TimeframeOption>('all');
  const [sessionId, setSessionId] = useState<string>('all');

  const [matches, setMatches] = useState<MatchRecord[]>(initialMatches);
  const [leaderboard, setLeaderboard] =
    useState<LeaderboardEntry[]>(initialLeaderboard);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFirstRender = useRef(true);

  const filteredSessions = useMemo(() => {
    if (sportFilter === 'all') return sessions;
    return sessions.filter((s) => s.sportId === sportFilter);
  }, [sessions, sportFilter]);

  function handleSportFilterChange(nextSport: 'all' | SportId) {
    setSportFilter(nextSport);
    if (
      nextSport !== 'all' &&
      sessionId !== 'all' &&
      !sessions.some((s) => s.id === sessionId && s.sportId === nextSport)
    ) {
      setSessionId('all');
    }
  }

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    const controller = new AbortController();
    async function loadFilteredData() {
      setLoading(true);
      setError(null);
      try {
        const historyParams = new URLSearchParams();
        const leaderboardParams = new URLSearchParams();

        if (sportFilter !== 'all') {
          historyParams.set('sportId', sportFilter);
          leaderboardParams.set('sportId', sportFilter);
        }

        if (sessionId !== 'all') {
          historyParams.set('sessionId', sessionId);
          leaderboardParams.set('sessionId', sessionId);
        } else {
          leaderboardParams.set('timeframe', timeframe);
        }

        const [historyRes, leaderboardRes] = await Promise.all([
          fetch(`/api/history?${historyParams.toString()}`, {
            cache: 'no-store',
            signal: controller.signal,
          }),
          fetch(`/api/leaderboard?${leaderboardParams.toString()}`, {
            cache: 'no-store',
            signal: controller.signal,
          }),
        ]);

        if (!historyRes.ok || !leaderboardRes.ok) {
          const errPayload = (await (
            !historyRes.ok ? historyRes : leaderboardRes
          )
            .json()
            .catch(() => null)) as { error?: string } | null;
          setError(errPayload?.error ?? 'Could not load history data.');
          return;
        }

        const [historyData, leaderboardData] = (await Promise.all([
          historyRes.json(),
          leaderboardRes.json(),
        ])) as [
          { matches?: MatchRecord[] },
          { leaderboard?: LeaderboardEntry[] },
        ];

        setMatches(historyData.matches ?? []);
        setLeaderboard(leaderboardData.leaderboard ?? []);
      } catch (err) {
        if ((err as { name?: string }).name === 'AbortError') return;
        setError('Network error while loading history data.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadFilteredData();
    return () => controller.abort();
  }, [sportFilter, timeframe, sessionId]);

  const displayedMatches = useMemo(() => {
    if (sessionId !== 'all' || timeframe === 'all') return matches;
    const cutoff = Date.now() - THIRTY_DAYS_MS;
    return matches.filter(
      (match) => (match.finishedAt ?? match.startedAt) >= cutoff,
    );
  }, [matches, sessionId, timeframe]);

  function formatTier(level: SkillTier | null): string | null {
    if (!level) return null;
    const displayTier = normalizeLevelForScale(level, club.levelScale);
    return `${displayTier} · ${formatLevelLabel(displayTier, true)}`;
  }

  const barAccentClass =
    sportFilter === 'pickleball' ? 'bg-pickleball' : 'bg-badminton';

  return (
    <div className="min-h-full">
      {/* Dark Split-Contrast Page Header Strip */}
      <section className="border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Performance Archive
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Match History &amp; Leaderboard
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                <History className="h-3.5 w-3.5 text-badminton" />
                {displayedMatches.length}{' '}
                {displayedMatches.length === 1 ? 'match' : 'matches'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                <Trophy className="h-3.5 w-3.5 text-pickleball-light" />
                {leaderboard.length} ranked
              </span>
            </div>
          </div>

          {/* Dual-Tab Switcher */}
          <div
            role="tablist"
            aria-label="History view tabs"
            className="inline-flex rounded-xl border border-stage-border bg-stage-card p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'history'
                  ? 'bg-white text-stage shadow-sm'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <History className="h-4 w-4" />
              <span>Match History</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'leaderboard'}
              onClick={() => setActiveTab('leaderboard')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                activeTab === 'leaderboard'
                  ? 'bg-white text-stage shadow-sm'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Trophy className="h-4 w-4" />
              <span>Leaderboard</span>
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {/* Filter Controls */}
        <section className="flex flex-col gap-4 rounded-2xl border border-canvas-border bg-canvas-panel p-4 shadow-panel lg:flex-row lg:items-center lg:justify-between">
          {/* Sport Filter Pills */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter by sport"
          >
            <button
              type="button"
              onClick={() => handleSportFilterChange('all')}
              aria-pressed={sportFilter === 'all'}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                sportFilter === 'all'
                  ? 'border-stage bg-stage text-white'
                  : 'border-canvas-border bg-canvas text-ink-muted hover:border-zinc-400 hover:text-ink'
              }`}
            >
              All Sports
            </button>
            {enabledSports.map((sport) => {
              const selected = sportFilter === sport.id;
              const isPickleball = sport.accentTheme === 'clay';
              return (
                <button
                  key={sport.id}
                  type="button"
                  onClick={() => handleSportFilterChange(sport.id)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? isPickleball
                        ? 'border-pickleball bg-pickleball text-white'
                        : 'border-badminton bg-badminton text-stage'
                      : 'border-canvas-border bg-canvas text-ink-muted hover:border-zinc-400 hover:text-ink'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      selected
                        ? isPickleball
                          ? 'bg-white'
                          : 'bg-stage'
                        : isPickleball
                          ? 'bg-pickleball'
                          : 'bg-badminton'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{sport.name}</span>
                </button>
              );
            })}
          </div>

          {/* Timeframe & Session Selector */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="inline-flex rounded-lg border border-canvas-border bg-canvas p-0.5"
              role="group"
              aria-label="Filter by timeframe"
            >
              {[
                { value: 'all' as const, label: 'All Time' },
                { value: '30d' as const, label: 'Last 30 Days' },
              ].map((option) => {
                const active =
                  sessionId === 'all' && timeframe === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setSessionId('all');
                      setTimeframe(option.value);
                    }}
                    aria-pressed={active}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-stage text-white shadow-sm'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            {filteredSessions.length > 0 && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-ink-subtle" />
                <select
                  aria-label="Filter by session"
                  value={sessionId}
                  onChange={(event) => setSessionId(event.target.value)}
                  className="h-9 max-w-[240px] rounded-lg border border-canvas-border bg-canvas px-2.5 text-xs font-semibold text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none"
                >
                  <option value="all">All Sessions</option>
                  {filteredSessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {formatSessionLabel(session)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {/* Tab Content */}
        {activeTab === 'history' ? (
          <section className="overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
            {loading ? (
              <div className="px-6 py-16 text-center text-sm text-ink-muted">
                Loading matches...
              </div>
            ) : displayedMatches.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <History className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
                <p className="text-sm font-semibold text-ink">
                  No completed matches found
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Finish matches in a live session to populate your club match
                  log.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-canvas-border">
                {displayedMatches.map((match) => {
                  const teamAWon = match.winner === 'A';
                  const teamBWon = match.winner === 'B';
                  const hasScore =
                    match.scoreA !== null && match.scoreB !== null;

                  return (
                    <li
                      key={match.id}
                      className="flex flex-col gap-4 px-5 py-4 hover:bg-canvas/60 transition-colors md:flex-row md:items-center md:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-2 md:w-48 shrink-0">
                        <SportPill sportId={match.sportId} />
                        <span className="rounded-md border border-canvas-border bg-canvas px-2 py-0.5 text-[11px] font-semibold text-ink-muted">
                          {match.courtNameSnapshot}
                        </span>
                        <span className="text-[11px] font-medium capitalize text-ink-subtle">
                          {match.format}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-center sm:gap-5">
                        <div
                          className={`flex-1 sm:text-right text-sm ${
                            teamAWon
                              ? 'font-bold text-ink'
                              : 'font-medium text-ink-muted'
                          }`}
                        >
                          {match.teamA.map((p) => p.name).join(' / ')}
                          {teamAWon && (
                            <span className="ml-2 inline-flex rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                              Win
                            </span>
                          )}
                        </div>

                        <div className="inline-flex shrink-0 items-center justify-center rounded-lg border border-stage-border bg-stage px-3 py-1 font-mono text-sm font-bold text-white">
                          {hasScore ? (
                            <>
                              <span
                                className={
                                  teamAWon ? 'text-badminton' : 'text-zinc-300'
                                }
                              >
                                {match.scoreA}
                              </span>
                              <span className="mx-2 text-zinc-500">–</span>
                              <span
                                className={
                                  teamBWon ? 'text-badminton' : 'text-zinc-300'
                                }
                              >
                                {match.scoreB}
                              </span>
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-zinc-300">
                              {match.winner
                                ? `Team ${match.winner}`
                                : 'Completed'}
                            </span>
                          )}
                        </div>

                        <div
                          className={`flex-1 text-sm ${
                            teamBWon
                              ? 'font-bold text-ink'
                              : 'font-medium text-ink-muted'
                          }`}
                        >
                          {teamBWon && (
                            <span className="mr-2 inline-flex rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                              Win
                            </span>
                          )}
                          {match.teamB.map((p) => p.name).join(' / ')}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-ink-subtle md:w-44 md:justify-end shrink-0">
                        <span className="inline-flex items-center gap-1 font-medium text-ink-muted">
                          <Clock className="h-3.5 w-3.5" />
                          {formatDuration(match.startedAt, match.finishedAt)}
                        </span>
                        <span>{formatCompletedAt(match.finishedAt)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : (
          <section className="overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
            {loading ? (
              <div className="px-6 py-16 text-center text-sm text-ink-muted">
                Loading leaderboard...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <Trophy className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
                <p className="text-sm font-semibold text-ink">
                  No rankings yet
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Complete matches in this timeframe to see player wins and win
                  rates.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-canvas-border text-sm">
                  <thead className="bg-canvas text-left text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                    <tr>
                      <th className="w-16 px-5 py-3">Rank</th>
                      <th className="px-4 py-3">Player</th>
                      {sportFilter !== 'all' && (
                        <th className="px-4 py-3">Level</th>
                      )}
                      <th className="px-4 py-3 text-right">Wins</th>
                      <th className="px-4 py-3 text-right">Losses</th>
                      <th className="px-4 py-3 text-right">Games</th>
                      <th className="w-52 px-5 py-3">Win Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-canvas-border bg-canvas-panel">
                    {leaderboard.map((entry, index) => {
                      const rank = index + 1;
                      const formattedLevel = formatTier(entry.currentLevel);
                      const isTopThree = rank <= 3;

                      return (
                        <tr
                          key={entry.playerId}
                          className="hover:bg-canvas/70 transition-colors"
                        >
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                rank === 1
                                  ? 'bg-stage text-badminton'
                                  : isTopThree
                                    ? 'bg-zinc-200 text-ink'
                                    : 'text-ink-subtle'
                              }`}
                            >
                              {rank}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-semibold text-ink">
                            {entry.playerName}
                          </td>
                          {sportFilter !== 'all' && (
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              {formattedLevel ? (
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                    sportFilter === 'pickleball'
                                      ? 'border-orange-200 bg-orange-50 text-orange-800'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  {formattedLevel}
                                </span>
                              ) : (
                                <span className="text-xs text-ink-subtle">
                                  —
                                </span>
                              )}
                            </td>
                          )}
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-bold text-ink tabular-nums">
                            {entry.wins}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-medium text-ink-muted tabular-nums">
                            {entry.losses}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-medium text-ink-muted tabular-nums">
                            {entry.gamesPlayed}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200">
                                <div
                                  className={`h-full rounded-full ${barAccentClass}`}
                                  style={{
                                    width: `${Math.max(0, Math.min(100, entry.winRate))}%`,
                                  }}
                                />
                              </div>
                              <span className="w-12 text-right text-xs font-bold text-ink tabular-nums">
                                {entry.winRate.toFixed(1)}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

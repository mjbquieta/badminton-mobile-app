'use client';

import { getSportDefinition } from '@matchly/core';
import type { Club, Player, QueueSession } from '@matchly/types';
import {
  ArrowRight,
  Clock,
  ExternalLink,
  Plus,
  Radio,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import React, { useMemo, useState } from 'react';
import { SportCourtSvg } from '@/components/courts/SportCourtSvg';
import { SportPill } from '@/components/SportPill';
import { NewSessionModal } from './NewSessionModal';

export interface SessionsHubClientProps {
  club: Club;
  initialSessions: QueueSession[];
  rosterPlayers: Player[];
}

function formatQueueMode(mode: QueueSession['queueMode']): string {
  return mode === 'paddle-stack' ? 'Paddle Stack' : 'Skill-Band';
}

function formatSessionTimestamp(timestampMs: number): string {
  return new Date(timestampMs).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatSessionDuration(startedAt: number, endedAt: number | null): string {
  if (!endedAt || endedAt <= startedAt) {
    return '—';
  }
  const totalMinutes = Math.max(1, Math.round((endedAt - startedAt) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) {
    return `${minutes}m`;
  }
  return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function SessionsHubClient({
  club,
  initialSessions,
  rosterPlayers,
}: SessionsHubClientProps) {
  const [sessions, setSessions] = useState<QueueSession[]>(initialSessions);
  const [modalOpen, setModalOpen] = useState(false);

  const { activeSessions, completedSessions } = useMemo(() => {
    const active: QueueSession[] = [];
    const completed: QueueSession[] = [];
    for (const session of sessions) {
      if (session.status === 'active') {
        active.push(session);
      } else {
        completed.push(session);
      }
    }
    return { activeSessions: active, completedSessions: completed };
  }, [sessions]);

  const enabledSportDefs = useMemo(
    () => club.enabledSports.map((sportId) => getSportDefinition(sportId)),
    [club.enabledSports],
  );

  function handleSessionCreated(session: QueueSession) {
    setSessions((prev) => [session, ...prev]);
  }

  const primarySportIsPickleball =
    club.enabledSports.length === 1 && club.enabledSports[0] === 'pickleball';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-canvas text-ink">
      {/* Dark-stage hub banner matching Split-Contrast Court Studio */}
      <section className="border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-7 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {enabledSportDefs.map((sport) => (
                <SportPill
                  key={sport.id}
                  sportId={sport.id}
                  label={sport.name}
                  tone="dark"
                />
              ))}
              {activeSessions.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  <Radio className="h-3 w-3" aria-hidden="true" />
                  {activeSessions.length} Live
                </span>
              )}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Sessions
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Launch live multi-court queueing boards for {club.name}, or open
                past sessions and public TV links.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold shadow-sm transition-colors ${
              primarySportIsPickleball
                ? 'bg-pickleball text-white hover:bg-orange-500'
                : 'bg-badminton text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
            <span>New Session</span>
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        {/* Empty State */}
        {sessions.length === 0 ? (
          <section className="overflow-hidden rounded-2xl border border-stage-border bg-stage text-white shadow-stage">
            <div className="grid grid-cols-1 gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:items-center">
              <div className="space-y-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-zinc-200">
                  Split-Contrast Court Studio
                </span>
                <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Ready for your first live night?
                </h2>
                <p className="max-w-xl text-sm leading-relaxed text-zinc-300">
                  Create a session with authentic court diagrams, automatic
                  skill-band matchmaking or paddle stacking, and a zero-login
                  Live TV link your players can follow from courtside.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors ${
                      primarySportIsPickleball
                        ? 'bg-pickleball text-white hover:bg-orange-500'
                        : 'bg-badminton text-zinc-950 hover:bg-emerald-400'
                    }`}
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    <span>Start Your First Session</span>
                  </button>
                  <Link
                    href="/roster"
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stage-border bg-stage-card px-4 py-2.5 text-sm font-semibold text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                  >
                    <span>Manage Roster ({rosterPlayers.length})</span>
                  </Link>
                </div>
              </div>

              <div
                className={`grid gap-3 ${
                  enabledSportDefs.length > 1 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-1' : 'grid-cols-1'
                }`}
              >
                {enabledSportDefs.slice(0, 2).map((sport) => (
                  <div
                    key={sport.id}
                    className="overflow-hidden rounded-xl border border-stage-border bg-stage-card p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {sport.name} Court
                      </span>
                      <SportPill
                        sportId={sport.id}
                        label={
                          sport.defaultQueueMode === 'paddle-stack'
                            ? 'Paddle Stack'
                            : 'Skill-Band'
                        }
                        tone="dark"
                      />
                    </div>
                    <div className="aspect-[2/1] w-full overflow-hidden rounded-lg">
                      <SportCourtSvg sportId={sport.id} className="h-full w-full" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Active Sessions */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold tracking-tight text-ink">
                  Active Sessions
                </h2>
                <span className="text-xs font-medium text-ink-subtle">
                  {activeSessions.length}{' '}
                  {activeSessions.length === 1 ? 'session' : 'sessions'} live
                </span>
              </div>

              {activeSessions.length === 0 ? (
                <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-canvas-border bg-canvas-panel px-5 py-6 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      No active sessions right now
                    </p>
                    <p className="mt-0.5 text-xs text-ink-subtle">
                      Spin up a new multi-court session to start assigning matches.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-stage px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-zinc-800"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Session</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {activeSessions.map((session) => {
                    const sportDef = getSportDefinition(session.sportId);
                    const isPickleball = session.sportId === 'pickleball';
                    return (
                      <article
                        key={session.id}
                        className="flex flex-col overflow-hidden rounded-2xl border border-stage-border bg-stage-card text-white shadow-stage"
                      >
                        <div className="relative aspect-[2/1] w-full overflow-hidden bg-stage p-3">
                          <SportCourtSvg
                            sportId={session.sportId}
                            className="h-full w-full"
                          />
                          <div className="pointer-events-none absolute left-5 top-5 flex items-center gap-1.5 rounded-full border border-white/20 bg-zinc-950/80 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-sm">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isPickleball
                                  ? 'bg-pickleball-light'
                                  : 'bg-badminton'
                              }`}
                              aria-hidden="true"
                            />
                            <span>LIVE</span>
                          </div>
                        </div>

                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <SportPill
                              sportId={session.sportId}
                              label={sportDef.name}
                              tone="dark"
                            />
                            <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-300">
                              {formatQueueMode(session.queueMode)}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <h3 className="truncate text-lg font-bold tracking-tight text-white">
                              {session.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
                              <span
                                className="inline-flex items-center gap-1"
                                suppressHydrationWarning
                              >
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                {formatSessionTimestamp(session.startedAt)}
                              </span>
                              <span className="font-mono font-semibold tracking-wider text-zinc-300">
                                TV: {session.shareCode}
                              </span>
                            </div>
                          </div>

                          <div className="mt-auto flex items-center gap-2 pt-2">
                            <Link
                              href={`/sessions/${session.id}`}
                              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                                isPickleball
                                  ? 'bg-pickleball text-white hover:bg-orange-500'
                                  : 'bg-badminton text-zinc-950 hover:bg-emerald-400'
                              }`}
                            >
                              <span>Open Board</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                            <Link
                              href={`/live/${session.shareCode}`}
                              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-stage-border bg-stage px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white"
                              title="Open public Live TV Display"
                            >
                              <span>Live TV</span>
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Completed Sessions */}
            {completedSessions.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold tracking-tight text-ink">
                    Completed Sessions
                  </h2>
                  <Link
                    href="/history"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink"
                  >
                    <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>All Match History</span>
                  </Link>
                </div>

                <div className="overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
                  <ul className="divide-y divide-canvas-border">
                    {completedSessions.map((session) => {
                      const sportDef = getSportDefinition(session.sportId);
                      return (
                        <li
                          key={session.id}
                          className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <SportPill
                                sportId={session.sportId}
                                label={sportDef.name}
                              />
                              <span className="truncate font-semibold text-ink">
                                {session.name}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-subtle">
                              <span suppressHydrationWarning>
                                {formatSessionTimestamp(session.startedAt)}
                              </span>
                              <span>· {formatQueueMode(session.queueMode)}</span>
                              <span>
                                · Duration{' '}
                                {formatSessionDuration(
                                  session.startedAt,
                                  session.endedAt,
                                )}
                              </span>
                              <span className="font-mono">
                                · {session.shareCode}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <Link
                              href={`/sessions/${session.id}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-canvas-border bg-canvas px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-zinc-200/70"
                            >
                              <span>Summary</span>
                            </Link>
                            <Link
                              href={`/history?sessionId=${encodeURIComponent(session.id)}`}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-canvas-border bg-canvas-panel px-3 py-1.5 text-xs font-semibold text-ink-muted transition-colors hover:bg-zinc-100 hover:text-ink"
                            >
                              <span>Matches</span>
                            </Link>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <NewSessionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        club={club}
        rosterPlayers={rosterPlayers}
        onCreated={handleSessionCreated}
      />
    </div>
  );
}

'use client';

import {
  findNextCompatibleQueueItem,
  getSkillBandPresets,
  getSportDefinition,
  isStackReady,
  sortWaitingPool,
} from '@matchly/core';
import type {
  Club,
  Gender,
  MatchFormat,
  MatchRecord,
  Player,
  QueueItem,
  SessionBoardState,
  SessionCourt,
  SessionPlayerAvailability,
  SkillBand,
  SkillTier,
  SwapDisposition,
} from '@matchly/types';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Power,
  Radio,
  Sparkles,
  Trophy,
  Tv,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { CourtCard } from '@/components/courts/CourtCard';
import { SportPill } from '@/components/SportPill';
import { FinishMatchModal } from './FinishMatchModal';
import { PaddleStackPanel } from './PaddleStackPanel';
import { QueuePanel } from './QueuePanel';
import { ShareLiveModal } from './ShareLiveModal';
import { SwapPlayerModal } from './SwapPlayerModal';
import { WaitingPoolPanel } from './WaitingPoolPanel';

export interface LiveSessionBoardProps {
  initialBoard: SessionBoardState;
  club: Club;
}

async function requestBoardMutation(
  url: string,
  init: RequestInit,
): Promise<SessionBoardState> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  let payload: { board?: SessionBoardState; error?: string } = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (!response.ok || !payload.board) {
    throw new Error(payload.error || 'Action failed. Please try again.');
  }
  return payload.board;
}

export function LiveSessionBoard({
  initialBoard,
  club,
}: LiveSessionBoardProps) {
  const [board, setBoard] = useState<SessionBoardState>(initialBoard);
  const [busy, setBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const sportDef = getSportDefinition(board.session.sportId);
  const isPickleball = board.session.sportId === 'pickleball';
  const isCompleted = board.session.status === 'completed';
  const isPaddleStack = board.session.queueMode === 'paddle-stack';

  const bandPresets = useMemo(
    () => getSkillBandPresets(board.levelScale),
    [board.levelScale],
  );
  const [selectedBand, setSelectedBand] = useState<SkillBand>(
    () => bandPresets[bandPresets.length - 1] ?? {
      id: '1-7',
      label: 'Mix (All Tiers)',
      minTier: 1,
      maxTier: 7,
    },
  );
  const [selectedFormat, setSelectedFormat] = useState<MatchFormat>(
    sportDef.defaultFormat,
  );

  // Modals & drawers
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [finishTarget, setFinishTarget] = useState<{
    court: SessionCourt;
    match: MatchRecord;
  } | null>(null);
  const [swapTarget, setSwapTarget] = useState<{
    item: QueueItem;
    player: Player;
  } | null>(null);
  const [addCourtOpen, setAddCourtOpen] = useState(false);
  const [newCourtName, setNewCourtName] = useState('');
  const [newCourtFormat, setNewCourtFormat] = useState<MatchFormat>(
    sportDef.defaultFormat,
  );
  const [newCourtBandId, setNewCourtBandId] = useState<string>('');
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [activeStackId, setActiveStackId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!bannerSuccess) {
      return;
    }
    const timer = window.setTimeout(() => setBannerSuccess(null), 3000);
    return () => window.clearTimeout(timer);
  }, [bannerSuccess]);

  const playersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const player of board.players) {
      map.set(player.id, player);
    }
    return map;
  }, [board.players]);

  const activeMatchesById = useMemo(() => {
    const map = new Map<string, MatchRecord>();
    for (const match of board.activeMatches) {
      if (match.status === 'in_progress') {
        map.set(match.id, match);
      }
    }
    return map;
  }, [board.activeMatches]);

  const { onCourtPlayerIds, queuedPlayerIds, busyPlayerIds } = useMemo(() => {
    const onCourt = new Set<string>();
    for (const match of board.activeMatches) {
      if (match.status !== 'in_progress') {
        continue;
      }
      for (const p of match.teamA) {
        onCourt.add(p.id);
      }
      for (const p of match.teamB) {
        onCourt.add(p.id);
      }
    }
    const queued = new Set<string>();
    for (const item of board.queueItems) {
      if (item.status !== 'queued') {
        continue;
      }
      for (const id of item.teamAPlayerIds) {
        queued.add(id);
      }
      for (const id of item.teamBPlayerIds) {
        queued.add(id);
      }
    }
    const combined = new Set<string>(onCourt);
    for (const id of queued) {
      combined.add(id);
    }
    return {
      onCourtPlayerIds: onCourt,
      queuedPlayerIds: queued,
      busyPlayerIds: combined,
    };
  }, [board.activeMatches, board.queueItems]);

  const waitingCandidates = useMemo(() => {
    const ordered = sortWaitingPool(board.sessionPlayers, busyPlayerIds);
    const list: Array<{
      sessionPlayer: (typeof ordered)[number];
      player: Player;
      level: SkillTier | null;
    }> = [];
    for (const sp of ordered) {
      const player = playersById.get(sp.playerId);
      if (!player) {
        continue;
      }
      const rawLevel = player.sportLevels[board.session.sportId] ?? null;
      list.push({ sessionPlayer: sp, player, level: rawLevel });
    }
    return list;
  }, [board.sessionPlayers, busyPlayerIds, playersById, board.session.sportId]);

  const sortedCourts = useMemo(
    () => [...board.courts].sort((a, b) => a.sortOrder - b.sortOrder),
    [board.courts],
  );

  // Auto-resolve target stack in paddle-stack mode (selected incomplete stack, else first incomplete stack)
  const resolvedTargetStack = useMemo(() => {
    if (!isPaddleStack || isCompleted) {
      return null;
    }
    const incomplete = board.queueItems
      .filter((item) => item.status === 'queued' && !isStackReady(item))
      .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
    if (activeStackId) {
      const match = incomplete.find((item) => item.id === activeStackId);
      if (match) {
        return match;
      }
    }
    return incomplete[0] ?? null;
  }, [isPaddleStack, isCompleted, board.queueItems, activeStackId]);

  const sessionBaseUrl = `/api/sessions/${board.session.id}`;
  const accentButton = isPickleball
    ? 'bg-orange-700 text-white hover:bg-orange-800'
    : 'bg-badminton text-zinc-950 hover:bg-emerald-400';

  async function runMutation(
    url: string,
    init: RequestInit,
    successMessage?: string,
  ): Promise<SessionBoardState> {
    setBusy(true);
    setBannerError(null);
    try {
      const updatedBoard = await requestBoardMutation(url, init);
      setBoard(updatedBoard);
      if (successMessage) {
        setBannerSuccess(successMessage);
      }
      return updatedBoard;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Something went wrong.';
      setBannerError(message);
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function handleSuggest() {
    try {
      await runMutation(
        `${sessionBaseUrl}/queue/suggest`,
        {
          method: 'POST',
          body: JSON.stringify({
            format: selectedFormat,
            kind: isPaddleStack ? 'stack' : 'match',
            skillBandLabel: selectedBand.label,
            skillBandMin: selectedBand.minTier,
            skillBandMax: selectedBand.maxTier,
          }),
        },
        isPaddleStack
          ? `Auto-filled ${selectedBand.label} stack.`
          : `Queued balanced ${selectedBand.label} match.`,
      );
    } catch {
      // Banner already displays error
    }
  }

  async function handleCreateManualQueueItem(payload: {
    format: MatchFormat;
    skillBandLabel: string;
    skillBandMin: SkillTier;
    skillBandMax: SkillTier;
    teamAPlayerIds: string[];
    teamBPlayerIds: string[];
  }) {
    await runMutation(
      `${sessionBaseUrl}/queue`,
      {
        method: 'POST',
        body: JSON.stringify({
          kind: 'match',
          ...payload,
        }),
      },
      'Custom match added to queue.',
    );
  }

  async function handleCreateEmptyStack() {
    try {
      const updated = await runMutation(
        `${sessionBaseUrl}/queue`,
        {
          method: 'POST',
          body: JSON.stringify({
            kind: 'stack',
            format: selectedFormat,
            skillBandLabel: selectedBand.label,
            skillBandMin: selectedBand.minTier,
            skillBandMax: selectedBand.maxTier,
            teamAPlayerIds: [],
            teamBPlayerIds: [],
          }),
        },
        'New paddle stack created.',
      );
      const newest = [...updated.queueItems]
        .filter((item) => item.status === 'queued')
        .sort((a, b) => b.position - a.position)[0];
      if (newest) {
        setActiveStackId(newest.id);
      }
    } catch {
      // Banner already displays error
    }
  }

  async function handleDropPaddle(stackId: string, playerId: string) {
    try {
      await runMutation(
        `${sessionBaseUrl}/queue`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            action: 'add_paddle',
            queueItemId: stackId,
            playerId,
          }),
        },
        'Paddle added to stack.',
      );
    } catch {
      // Banner already displays error
    }
  }

  async function handleReorder(orderedItemIds: string[]) {
    try {
      await runMutation(`${sessionBaseUrl}/queue`, {
        method: 'PATCH',
        body: JSON.stringify({ orderedItemIds }),
      });
    } catch {
      // Banner already displays error
    }
  }

  async function handleRemoveQueueItem(queueItemId: string) {
    try {
      await runMutation(
        `${sessionBaseUrl}/queue?itemId=${encodeURIComponent(queueItemId)}`,
        { method: 'DELETE' },
        'Removed item from queue.',
      );
    } catch {
      // Banner already displays error
    }
  }

  async function handleStartCourt(courtId: string, queueItemId?: string) {
    try {
      await runMutation(
        `${sessionBaseUrl}/courts/${encodeURIComponent(courtId)}/start`,
        {
          method: 'POST',
          body: JSON.stringify(queueItemId ? { queueItemId } : {}),
        },
        'Match started on court.',
      );
    } catch {
      // Banner already displays error
    }
  }

  async function handleConfirmFinish(payload: {
    scoreA: number | null;
    scoreB: number | null;
    winner: 'A' | 'B' | null;
  }) {
    if (!finishTarget) {
      return;
    }
    await runMutation(
      `${sessionBaseUrl}/courts/${encodeURIComponent(finishTarget.court.id)}/finish`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      `${finishTarget.court.name} is now open.`,
    );
    setFinishTarget(null);
  }

  async function handleConfirmSwap(payload: {
    targetQueueItemId: string;
    removedPlayerId: string;
    replacementPlayerId: string | null;
    disposition: SwapDisposition;
  }) {
    await runMutation(
      `${sessionBaseUrl}/queue/${encodeURIComponent(payload.targetQueueItemId)}/swap`,
      {
        method: 'POST',
        body: JSON.stringify({
          removedPlayerId: payload.removedPlayerId,
          replacementPlayerId: payload.replacementPlayerId,
          disposition: payload.disposition,
        }),
      },
      payload.disposition === 'queue_next'
        ? 'Swapped — removed player queued next.'
        : payload.disposition === 'queue_last'
          ? 'Swapped — removed player moved to back of band.'
          : 'Swapped — removed player marked away.',
    );
    setSwapTarget(null);
  }

  async function handleTogglePlayerStatus(
    playerId: string,
    status: SessionPlayerAvailability,
  ) {
    try {
      await runMutation(
        `${sessionBaseUrl}/players/${encodeURIComponent(playerId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
      );
    } catch {
      // Banner already displays error
    }
  }

  async function handleAddWalkIn(payload: {
    name: string;
    gender: Gender;
    level: SkillTier;
  }) {
    await runMutation(
      `${sessionBaseUrl}/players`,
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, status: 'active' }),
      },
      `${payload.name} checked in and saved to roster.`,
    );
  }

  async function handleAddCourtSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = newCourtName.trim();
    if (!trimmed) {
      setBannerError('Enter a court name.');
      return;
    }
    const band = bandPresets.find((b) => b.id === newCourtBandId);
    try {
      await runMutation(
        `${sessionBaseUrl}/courts`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: trimmed,
            format: newCourtFormat,
            skillBandMin: band ? band.minTier : null,
            skillBandMax: band ? band.maxTier : null,
          }),
        },
        `${trimmed} added to session.`,
      );
      setNewCourtName('');
      setNewCourtBandId('');
      setAddCourtOpen(false);
    } catch {
      // Banner already displays error
    }
  }

  async function handleEndSession() {
    try {
      await runMutation(
        `${sessionBaseUrl}/end`,
        { method: 'POST' },
        'Session ended and saved to history.',
      );
      setEndConfirmOpen(false);
    } catch {
      // Banner already displays error
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-canvas text-ink">
      {/* Top Dark Live Courts Stage */}
      <section className="border-b border-stage-border bg-stage text-white">
        <div
          className={`h-1 w-full ${
            isPickleball ? 'bg-pickleball' : 'bg-badminton'
          }`}
        />
        <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
          {/* Header Row */}
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/sessions"
                  className="inline-flex items-center gap-1 rounded-lg border border-stage-border bg-stage-card px-2.5 py-1 text-xs font-semibold text-zinc-300 transition-colors hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sessions</span>
                </Link>
                <SportPill
                  sportId={board.session.sportId}
                  label={sportDef.name}
                  tone="dark"
                />
                <span className="rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-semibold text-zinc-200">
                  {isPaddleStack ? 'Paddle Stack' : 'Skill-Band'}
                </span>
                {isCompleted ? (
                  <span className="rounded-full border border-zinc-600 bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold text-zinc-300">
                    Session Ended
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                    <Radio className="h-3 w-3" aria-hidden="true" />
                    LIVE
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  {board.session.name}
                </h1>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {club.name} · {board.courts.length}{' '}
                  {board.courts.length === 1 ? 'court' : 'courts'} · Share code{' '}
                  <span className="font-mono font-bold text-zinc-200">
                    {board.session.shareCode}
                  </span>
                </p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-stage-border bg-stage-card px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-zinc-800"
              >
                <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Share Live TV (QR)</span>
              </button>

              {!isCompleted ? (
                <>
                  <button
                    type="button"
                    onClick={handleSuggest}
                    disabled={busy}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition-colors disabled:opacity-55 ${accentButton}`}
                  >
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isPaddleStack
                        ? 'Auto-Fill Stack'
                        : 'Auto-Suggest Match'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddCourtOpen((open) => !open)}
                    disabled={busy}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-stage-border bg-stage-card px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-zinc-800 disabled:opacity-55"
                  >
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Add Court</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEndConfirmOpen(true)}
                    disabled={busy}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-200 transition-colors hover:bg-red-500/20 disabled:opacity-55"
                  >
                    <Power className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>End Session</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/history"
                  className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold ${accentButton}`}
                >
                  <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>View History</span>
                </Link>
              )}
            </div>
          </div>

          {/* Inline Add Court Drawer */}
          {addCourtOpen && !isCompleted && (
            <form
              onSubmit={handleAddCourtSubmit}
              className="flex flex-wrap items-end gap-3 rounded-2xl border border-stage-border bg-stage-card p-4"
            >
              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="add-court-name"
                  className="block text-[11px] font-semibold text-zinc-300"
                >
                  Court Name
                </label>
                <input
                  id="add-court-name"
                  type="text"
                  value={newCourtName}
                  onChange={(event) => setNewCourtName(event.target.value)}
                  placeholder={`Court ${board.courts.length + 1}`}
                  className="mt-1 w-full rounded-xl border border-stage-border bg-zinc-950/70 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="add-court-format"
                  className="block text-[11px] font-semibold text-zinc-300"
                >
                  Format
                </label>
                <select
                  id="add-court-format"
                  value={newCourtFormat}
                  onChange={(event) =>
                    setNewCourtFormat(event.target.value as MatchFormat)
                  }
                  className="mt-1 rounded-xl border border-stage-border bg-zinc-950/70 px-3 py-2 text-sm text-white"
                >
                  <option value="doubles">Doubles (2v2)</option>
                  <option value="singles">Singles (1v1)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="add-court-band"
                  className="block text-[11px] font-semibold text-zinc-300"
                >
                  Skill-Band Pin (optional)
                </label>
                <select
                  id="add-court-band"
                  value={newCourtBandId}
                  onChange={(event) => setNewCourtBandId(event.target.value)}
                  className="mt-1 rounded-xl border border-stage-border bg-zinc-950/70 px-3 py-2 text-sm text-white"
                >
                  <option value="">Any / Shared Queue</option>
                  {bandPresets.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold ${accentButton}`}
                >
                  Add Court
                </button>
                <button
                  type="button"
                  onClick={() => setAddCourtOpen(false)}
                  className="min-h-[40px] rounded-xl border border-stage-border px-3 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {/* Feedback Banners */}
          {bannerError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-950/70 px-4 py-2.5 text-xs font-medium text-red-100"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {bannerError}
              </span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {bannerSuccess && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-950/70 px-4 py-2.5 text-xs font-medium text-emerald-100"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {bannerSuccess}
              </span>
              <button
                type="button"
                onClick={() => setBannerSuccess(null)}
                aria-label="Dismiss message"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Responsive Multi-Court Grid (3 courts side-by-side on desktop) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {sortedCourts.map((court) => {
              const activeMatch = court.activeMatchId
                ? activeMatchesById.get(court.activeMatchId) ?? null
                : null;
              const compatibleNext =
                !activeMatch && !isCompleted
                  ? findNextCompatibleQueueItem(board.queueItems, court)
                  : null;
              const nextQueueLabel = compatibleNext
                ? isPaddleStack
                  ? `Load Stack #${compatibleNext.position + 1} →`
                  : `Start #${compatibleNext.position + 1} →`
                : null;

              return (
                <CourtCard
                  key={court.id}
                  sportId={board.session.sportId}
                  levelScale={board.levelScale}
                  court={court}
                  activeMatch={activeMatch}
                  nextQueueLabel={nextQueueLabel}
                  nowMs={
                    isCompleted
                      ? (board.session.endedAt ?? board.session.startedAt)
                      : undefined
                  }
                  readOnly={isCompleted}
                  isBusy={busy}
                  onStartNext={
                    compatibleNext
                      ? () => handleStartCourt(court.id, compatibleNext.id)
                      : undefined
                  }
                  onFinish={
                    activeMatch
                      ? () => setFinishTarget({ court, match: activeMatch })
                      : undefined
                  }
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Lower Light Workspace: Queue / Paddle Stacks + Waiting Pool */}
      <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 xl:col-span-8">
            {isPaddleStack ? (
              <PaddleStackPanel
                sportId={board.session.sportId}
                levelScale={board.levelScale}
                queueItems={board.queueItems}
                courts={sortedCourts}
                playersById={playersById}
                waitingCandidates={waitingCandidates}
                selectedBand={selectedBand}
                onSelectBand={setSelectedBand}
                selectedFormat={selectedFormat}
                onSelectFormat={setSelectedFormat}
                activeStackId={resolvedTargetStack?.id ?? null}
                onSelectActiveStackId={setActiveStackId}
                isCompleted={isCompleted}
                isBusy={busy}
                onCreateEmptyStack={handleCreateEmptyStack}
                onAutoFillStack={handleSuggest}
                onDropPaddle={handleDropPaddle}
                onOpenSwap={(item, player) => setSwapTarget({ item, player })}
                onReorder={handleReorder}
                onLoadStackToCourt={handleStartCourt}
                onRemoveItem={handleRemoveQueueItem}
              />
            ) : (
              <QueuePanel
                sportId={board.session.sportId}
                levelScale={board.levelScale}
                defaultFormat={sportDef.defaultFormat}
                queueItems={board.queueItems}
                courts={sortedCourts}
                playersById={playersById}
                waitingCandidates={waitingCandidates}
                selectedBand={selectedBand}
                onSelectBand={setSelectedBand}
                selectedFormat={selectedFormat}
                onSelectFormat={setSelectedFormat}
                isCompleted={isCompleted}
                isBusy={busy}
                onSuggestMatch={handleSuggest}
                onCreateManualMatch={handleCreateManualQueueItem}
                onOpenSwap={(item, player) => setSwapTarget({ item, player })}
                onReorder={handleReorder}
                onSendToCourt={handleStartCourt}
                onRemoveItem={handleRemoveQueueItem}
              />
            )}
          </div>

          <div className="lg:col-span-5 xl:col-span-4">
            <WaitingPoolPanel
              sportId={board.session.sportId}
              levelScale={board.levelScale}
              sessionPlayers={board.sessionPlayers}
              playersById={playersById}
              onCourtPlayerIds={onCourtPlayerIds}
              queuedPlayerIds={queuedPlayerIds}
              isCompleted={isCompleted}
              isBusy={busy}
              nowMs={nowMs}
              targetStack={resolvedTargetStack}
              onDropPaddle={
                resolvedTargetStack
                  ? (playerId) =>
                      handleDropPaddle(resolvedTargetStack.id, playerId)
                  : undefined
              }
              onToggleStatus={handleTogglePlayerStatus}
              onAddWalkIn={handleAddWalkIn}
            />
          </div>
        </div>
      </section>

      {/* Modals */}
      <ShareLiveModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        sessionName={board.session.name}
        shareCode={board.session.shareCode}
        sportId={board.session.sportId}
      />

      <FinishMatchModal
        open={finishTarget !== null}
        onClose={() => setFinishTarget(null)}
        sportId={board.session.sportId}
        levelScale={board.levelScale}
        court={finishTarget?.court ?? null}
        match={finishTarget?.match ?? null}
        isBusy={busy}
        onConfirm={handleConfirmFinish}
      />

      <SwapPlayerModal
        open={swapTarget !== null}
        onClose={() => setSwapTarget(null)}
        sportId={board.session.sportId}
        levelScale={board.levelScale}
        queueItem={swapTarget?.item ?? null}
        removedPlayer={swapTarget?.player ?? null}
        waitingCandidates={waitingCandidates}
        isBusy={busy}
        onConfirm={handleConfirmSwap}
      />

      {/* End Session confirmation modal */}
      {endConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-session-modal-title"
          onClick={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setEndConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-canvas-border bg-canvas-panel p-6 text-ink shadow-2xl">
            <h2
              id="end-session-modal-title"
              className="text-lg font-bold tracking-tight text-ink"
            >
              End this session?
            </h2>
            <p className="mt-2 text-sm text-ink-muted">
              All completed matches and player win stats remain saved in club
              history. The Live TV link will update to show &ldquo;Session
              Ended&rdquo;.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEndConfirmOpen(false)}
                disabled={busy}
                className="min-h-[42px] rounded-xl border border-canvas-border bg-white px-4 py-2 text-sm font-semibold text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleEndSession}
                disabled={busy}
                className="min-h-[42px] rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-55"
              >
                {busy ? 'Ending...' : 'End Session'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

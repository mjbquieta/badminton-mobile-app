'use client';

import {
  formatLevelLabel,
  getSkillBandPresets,
  getSportDefinition,
  getVisibleSkillTiers,
} from '@matchly/core';
import type {
  Club,
  MatchFormat,
  Player,
  QueueMode,
  QueueSession,
  SessionPlayerAvailability,
  SkillTier,
  SportDefinition,
  SportId,
} from '@matchly/types';
import {
  AlertCircle,
  Check,
  Layers,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useEffect, useMemo, useState } from 'react';
import { SportPill } from '@/components/SportPill';

export interface NewSessionModalProps {
  open: boolean;
  onClose: () => void;
  club: Club;
  rosterPlayers: Player[];
  onCreated?: (session: QueueSession) => void;
}

interface DraftCourt {
  name: string;
  format: MatchFormat;
  bandId: string; // '' means Any / Shared Queue
}

interface RosterSelectionEntry {
  selected: boolean;
  status: SessionPlayerAvailability;
}

const COURT_PRESETS = [1, 2, 3, 4] as const;
const MAX_COURTS = 20;

function formatDefaultSessionName(sportDef: SportDefinition): string {
  const now = new Date();
  const label = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${sportDef.name} — ${label}`;
}

function buildInitialCourts(
  count: number,
  defaultFormat: MatchFormat,
  existing: DraftCourt[] = [],
): DraftCourt[] {
  const safeCount = Math.max(1, Math.min(MAX_COURTS, Math.trunc(count) || 1));
  return Array.from({ length: safeCount }, (_, index) => {
    const prev = existing[index];
    if (prev) {
      return prev;
    }
    return {
      name: `Court ${index + 1}`,
      format: defaultFormat,
      bandId: '',
    };
  });
}

function buildDefaultRosterMap(
  players: Player[],
): Record<string, RosterSelectionEntry> {
  const map: Record<string, RosterSelectionEntry> = {};
  for (const player of players) {
    map[player.id] = {
      selected: player.defaultActive,
      status: 'active',
    };
  }
  return map;
}

export function NewSessionModal({
  open,
  onClose,
  club,
  rosterPlayers,
  onCreated,
}: NewSessionModalProps) {
  const router = useRouter();

  const enabledSports = useMemo<SportDefinition[]>(() => {
    const ids = club.enabledSports.length > 0 ? club.enabledSports : ['badminton'];
    return ids.map((id) => getSportDefinition(id));
  }, [club.enabledSports]);

  const initialSport = enabledSports[0];
  const visibleTiers = useMemo(
    () => getVisibleSkillTiers(club.levelScale),
    [club.levelScale],
  );
  const bandPresets = useMemo(
    () => getSkillBandPresets(club.levelScale),
    [club.levelScale],
  );
  const bandsById = useMemo(
    () => new Map(bandPresets.map((band) => [band.id, band])),
    [bandPresets],
  );

  const activeRoster = useMemo(
    () => rosterPlayers.filter((player) => !player.archived),
    [rosterPlayers],
  );

  const [sportId, setSportId] = useState<SportId>(initialSport.id);
  const [name, setName] = useState<string>(() =>
    formatDefaultSessionName(initialSport),
  );
  const [nameEdited, setNameEdited] = useState(false);
  const [queueMode, setQueueMode] = useState<QueueMode>(
    initialSport.defaultQueueMode,
  );
  const [courtCount, setCourtCount] = useState<number>(() =>
    Math.max(1, Math.min(MAX_COURTS, club.defaultCourtCount || 2)),
  );
  const [customCountOpen, setCustomCountOpen] = useState<boolean>(
    () => (club.defaultCourtCount || 2) > 4,
  );
  const [courts, setCourts] = useState<DraftCourt[]>(() =>
    buildInitialCourts(club.defaultCourtCount || 2, initialSport.defaultFormat),
  );
  const [rosterMap, setRosterMap] = useState<
    Record<string, RosterSelectionEntry>
  >(() => buildDefaultRosterMap(activeRoster));
  const [inlineLevels, setInlineLevels] = useState<
    Record<string, Record<string, SkillTier>>
  >({});
  const [rosterSearch, setRosterSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selectedSportDef = useMemo(
    () => getSportDefinition(sportId),
    [sportId],
  );

  // Re-sync defaults each time the modal opens
  useEffect(() => {
    if (!open) {
      return;
    }
    const defaultSport = enabledSports[0];
    const defaultCount = Math.max(
      1,
      Math.min(MAX_COURTS, club.defaultCourtCount || 2),
    );
    setSportId(defaultSport.id);
    setName(formatDefaultSessionName(defaultSport));
    setNameEdited(false);
    setQueueMode(defaultSport.defaultQueueMode);
    setCourtCount(defaultCount);
    setCustomCountOpen(defaultCount > 4);
    setCourts(buildInitialCourts(defaultCount, defaultSport.defaultFormat));
    setRosterMap(buildDefaultRosterMap(activeRoster));
    setInlineLevels({});
    setRosterSearch('');
    setErrorMessage(null);
    setSubmitting(false);
  }, [open, enabledSports, club.defaultCourtCount, activeRoster]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open) {
      return;
    }
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, submitting, onClose]);

  if (!open) {
    return null;
  }

  function handleSelectSport(nextSportId: SportId) {
    const nextDef = getSportDefinition(nextSportId);
    setSportId(nextSportId);
    setQueueMode(nextDef.defaultQueueMode);
    if (!nameEdited) {
      setName(formatDefaultSessionName(nextDef));
    }
    setCourts((prev) =>
      prev.map((court) => ({
        ...court,
        format: nextDef.supportedFormats.includes(court.format)
          ? court.format
          : nextDef.defaultFormat,
      })),
    );
  }

  function handleSetCourtCount(nextCount: number) {
    const clamped = Math.max(1, Math.min(MAX_COURTS, Math.trunc(nextCount) || 1));
    setCourtCount(clamped);
    setCourts((prev) =>
      buildInitialCourts(clamped, selectedSportDef.defaultFormat, prev),
    );
  }

  function handleUpdateCourt(index: number, patch: Partial<DraftCourt>) {
    setCourts((prev) =>
      prev.map((court, i) => (i === index ? { ...court, ...patch } : court)),
    );
  }

  function handleTogglePlayer(playerId: string) {
    setRosterMap((prev) => {
      const current = prev[playerId] ?? { selected: false, status: 'active' };
      return {
        ...prev,
        [playerId]: {
          selected: !current.selected,
          status: current.status,
        },
      };
    });
  }

  function handleSetPlayerStatus(
    playerId: string,
    status: SessionPlayerAvailability,
  ) {
    setRosterMap((prev) => ({
      ...prev,
      [playerId]: {
        selected: true,
        status,
      },
    }));
  }

  function handleSetInlineLevel(playerId: string, tier: SkillTier | '') {
    setInlineLevels((prev) => {
      const sportMap = { ...(prev[sportId] ?? {}) };
      if (tier === '') {
        delete sportMap[playerId];
      } else {
        sportMap[playerId] = tier;
      }
      return {
        ...prev,
        [sportId]: sportMap,
      };
    });
  }

  function handleBulkRosterAction(mode: 'all' | 'defaults' | 'clear') {
    const next: Record<string, RosterSelectionEntry> = {};
    for (const player of activeRoster) {
      if (mode === 'all') {
        next[player.id] = {
          selected: true,
          status: rosterMap[player.id]?.status ?? 'active',
        };
      } else if (mode === 'defaults') {
        next[player.id] = { selected: player.defaultActive, status: 'active' };
      } else {
        next[player.id] = { selected: false, status: 'active' };
      }
    }
    setRosterMap(next);
  }

  const filteredRoster = activeRoster.filter((player) => {
    const query = rosterSearch.trim().toLowerCase();
    if (!query) {
      return true;
    }
    return player.name.toLowerCase().includes(query);
  });

  const selectedCount = activeRoster.filter(
    (p) => rosterMap[p.id]?.selected,
  ).length;
  const activeSelectedCount = activeRoster.filter(
    (p) => rosterMap[p.id]?.selected && rosterMap[p.id]?.status === 'active',
  ).length;
  const awaySelectedCount = selectedCount - activeSelectedCount;
  const currentSportInlineLevels = inlineLevels[sportId] ?? {};
  const missingLevelSelectedCount = activeRoster.filter((p) => {
    const selected = rosterMap[p.id]?.selected;
    if (!selected) {
      return false;
    }
    const existing = p.sportLevels[sportId];
    const assigned = currentSportInlineLevels[p.id];
    return existing === undefined && assigned === undefined;
  }).length;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMessage('Please enter a session name.');
      return;
    }
    const cleanedCourts = courts.map((court, index) => {
      const band = court.bandId ? bandsById.get(court.bandId) : undefined;
      return {
        name: court.name.trim() || `Court ${index + 1}`,
        format: court.format,
        skillBandMin: band ? band.minTier : null,
        skillBandMax: band ? band.maxTier : null,
      };
    });

    if (cleanedCourts.length < 1) {
      setErrorMessage('Add at least one court to start the session.');
      return;
    }

    const initialPlayers = activeRoster
      .filter((player) => rosterMap[player.id]?.selected)
      .map((player) => {
        const entry = rosterMap[player.id]!;
        const inlineLevel = currentSportInlineLevels[player.id];
        return {
          playerId: player.id,
          status: entry.status,
          ...(inlineLevel !== undefined ? { level: inlineLevel } : {}),
        };
      });

    setSubmitting(true);
    try {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sportId,
          name: trimmedName,
          queueMode,
          courts: cleanedCourts,
          initialPlayers,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { session?: QueueSession; error?: string }
        | null;

      if (!response.ok || !data?.session) {
        setErrorMessage(
          data?.error ?? 'Could not create session. Please try again.',
        );
        return;
      }

      onCreated?.(data.session);
      onClose();
      router.push(`/sessions/${data.session.id}`);
      router.refresh();
    } catch {
      setErrorMessage('Network error while starting session. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const isPickleball = sportId === 'pickleball';
  const submitButtonClass = isPickleball
    ? 'bg-orange-700 hover:bg-orange-800 text-white'
    : 'bg-badminton hover:bg-badminton-dark text-zinc-950';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-session-modal-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-stage-border bg-canvas text-ink shadow-2xl sm:rounded-2xl"
      >
        {/* Dark-stage modal header */}
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-stage-border bg-stage px-5 py-4 text-white sm:px-6">
          <div className="min-w-0">
            <h2
              id="new-session-modal-title"
              className="text-lg font-bold tracking-tight"
            >
              Start New Session
            </h2>
            <p className="text-xs text-zinc-400">
              Configure sport, courts, queueing workflow, and tonight&apos;s roster.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stage-border bg-stage-card text-zinc-300 transition-colors hover:text-white disabled:opacity-50"
            aria-label="Close new session modal"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
            {errorMessage && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* 1. Sport selection */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Sport
                </label>
                {enabledSports.length === 1 && (
                  <SportPill sportId={enabledSports[0].id} label={enabledSports[0].name} />
                )}
              </div>

              {enabledSports.length > 1 && (
                <div
                  className="grid grid-cols-2 gap-2.5 sm:grid-cols-2"
                  role="radiogroup"
                  aria-label="Select session sport"
                >
                  {enabledSports.map((sport) => {
                    const active = sport.id === sportId;
                    const sportIsPickle = sport.id === 'pickleball';
                    const activeClasses = sportIsPickle
                      ? 'border-pickleball bg-orange-50 text-orange-950 ring-1 ring-pickleball'
                      : 'border-badminton bg-emerald-50 text-emerald-950 ring-1 ring-badminton';
                    const dotClass = sportIsPickle
                      ? 'bg-pickleball'
                      : 'bg-badminton';

                    return (
                      <button
                        key={sport.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectSport(sport.id)}
                        className={`flex min-h-[48px] items-center justify-between rounded-xl border px-4 py-2.5 text-left transition-all ${
                          active
                            ? activeClasses
                            : 'border-canvas-border bg-canvas-panel text-ink hover:border-zinc-300'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={`h-3 w-3 rounded-full ${dotClass}`}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold">{sport.name}</span>
                        </span>
                        <span className="text-[11px] font-medium text-ink-subtle">
                          {sport.defaultQueueMode === 'paddle-stack'
                            ? 'Paddle Stack'
                            : 'Skill-Band'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 2. Session Name & Queue Mode */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="session-name-input"
                  className="text-xs font-bold uppercase tracking-wider text-ink-muted"
                >
                  Session Name
                </label>
                <input
                  id="session-name-input"
                  type="text"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setNameEdited(true);
                  }}
                  placeholder={`${selectedSportDef.name} Session`}
                  maxLength={120}
                  className="w-full rounded-xl border border-canvas-border bg-canvas-panel px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-zinc-400 focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink"
                />
              </div>

              {selectedSportDef.supportedQueueModes.length > 1 && (
                <div className="space-y-2 sm:col-span-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Queueing Mode
                  </span>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        {
                          mode: 'skill-band' as QueueMode,
                          title: 'QM Skill-Band',
                          desc: 'Smart fairness suggestions filtered by skill tier.',
                          icon: Sparkles,
                        },
                        {
                          mode: 'paddle-stack' as QueueMode,
                          title: 'Paddle Stacking',
                          desc: '4-player rack stacks with quick slot swaps.',
                          icon: Layers,
                        },
                      ] as const
                    )
                      .filter(({ mode }) =>
                        selectedSportDef.supportedQueueModes.includes(mode),
                      )
                      .map(({ mode, title, desc, icon: Icon }) => {
                        const selected = queueMode === mode;
                        const isDefault =
                          selectedSportDef.defaultQueueMode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setQueueMode(mode)}
                            className={`flex flex-col items-start gap-1 rounded-xl border px-3.5 py-3 text-left transition-all ${
                              selected
                                ? 'border-stage bg-stage text-white shadow-sm'
                                : 'border-canvas-border bg-canvas-panel text-ink hover:border-zinc-300'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="flex items-center gap-2 text-sm font-bold">
                                <Icon
                                  className="h-4 w-4 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>{title}</span>
                              </span>
                              {isDefault && (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    selected
                                      ? 'bg-white/15 text-zinc-200'
                                      : 'bg-zinc-100 text-ink-muted'
                                  }`}
                                >
                                  Default
                                </span>
                              )}
                            </div>
                            <p
                              className={`text-xs ${
                                selected ? 'text-zinc-300' : 'text-ink-subtle'
                              }`}
                            >
                              {desc}
                            </p>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>

            {/* 3. Courts & Optional Skill-Band Pinning */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Courts ({courtCount})
                </label>
                <div className="flex items-center gap-1.5">
                  {COURT_PRESETS.map((preset) => {
                    const active = !customCountOpen && courtCount === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setCustomCountOpen(false);
                          handleSetCourtCount(preset);
                        }}
                        className={`h-8 min-w-[36px] rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                          active
                            ? 'border-stage bg-stage text-white'
                            : 'border-canvas-border bg-canvas-panel text-ink hover:border-zinc-300'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setCustomCountOpen(true)}
                    className={`h-8 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                      customCountOpen
                        ? 'border-stage bg-stage text-white'
                        : 'border-canvas-border bg-canvas-panel text-ink hover:border-zinc-300'
                    }`}
                  >
                    Custom
                  </button>
                  {customCountOpen && (
                    <input
                      type="number"
                      min={1}
                      max={MAX_COURTS}
                      value={courtCount}
                      onChange={(event) =>
                        handleSetCourtCount(Number(event.target.value))
                      }
                      aria-label="Custom court count"
                      className="h-8 w-16 rounded-lg border border-canvas-border bg-canvas-panel px-2 text-center text-xs font-bold tabular-nums focus:border-ink focus:outline-none"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-canvas-border bg-canvas-panel p-3">
                {courts.map((court, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-1 gap-2 border-b border-canvas-border/70 pb-2.5 last:border-b-0 last:pb-0 sm:grid-cols-[1fr_auto_180px] sm:items-center"
                  >
                    <input
                      type="text"
                      value={court.name}
                      onChange={(event) =>
                        handleUpdateCourt(index, { name: event.target.value })
                      }
                      aria-label={`Court ${index + 1} name`}
                      placeholder={`Court ${index + 1}`}
                      maxLength={60}
                      className="rounded-lg border border-canvas-border bg-canvas px-3 py-1.5 text-sm font-medium text-ink focus:border-ink focus:bg-white focus:outline-none"
                    />

                    <div
                      className="inline-flex rounded-lg border border-canvas-border bg-canvas p-0.5"
                      role="group"
                      aria-label={`Court ${index + 1} format`}
                    >
                      {(['doubles', 'singles'] as const).map((fmt) => {
                        const active = court.format === fmt;
                        return (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() => handleUpdateCourt(index, { format: fmt })}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-stage text-white shadow-sm'
                                : 'text-ink-muted hover:text-ink'
                            }`}
                          >
                            {fmt === 'doubles' ? 'Doubles' : 'Singles'}
                          </button>
                        );
                      })}
                    </div>

                    <select
                      value={court.bandId}
                      onChange={(event) =>
                        handleUpdateCourt(index, { bandId: event.target.value })
                      }
                      aria-label={`Court ${index + 1} skill band pin`}
                      className="rounded-lg border border-canvas-border bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink focus:border-ink focus:bg-white focus:outline-none"
                    >
                      <option value="">Any / Shared Queue</option>
                      {bandPresets.map((band) => (
                        <option key={band.id} value={band.id}>
                          {band.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </section>

            {/* 4. Initial Session Roster Checklist */}
            <section className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks
                    className="h-4 w-4 text-ink-muted"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Initial Roster ({activeSelectedCount} Active
                    {awaySelectedCount > 0 ? ` · ${awaySelectedCount} Away` : ''})
                  </span>
                </div>

                {activeRoster.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleBulkRosterAction('all')}
                      className="rounded-md px-2 py-1 font-medium text-ink-muted hover:bg-zinc-200/70 hover:text-ink"
                    >
                      Check All
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkRosterAction('defaults')}
                      className="rounded-md px-2 py-1 font-medium text-ink-muted hover:bg-zinc-200/70 hover:text-ink"
                    >
                      Defaults
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkRosterAction('clear')}
                      className="rounded-md px-2 py-1 font-medium text-ink-muted hover:bg-zinc-200/70 hover:text-ink"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {missingLevelSelectedCount > 0 && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  {missingLevelSelectedCount} selected{' '}
                  {missingLevelSelectedCount === 1 ? 'player is' : 'players are'}{' '}
                  missing a {selectedSportDef.name} rating. Assign levels inline
                  below (optional — saves straight to your club roster).
                </p>
              )}

              {activeRoster.length === 0 ? (
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-canvas-border bg-canvas-panel px-4 py-5 text-sm text-ink-muted">
                  <Users className="h-5 w-5 shrink-0 opacity-60" />
                  <span>
                    No club players yet — you can start this session empty and
                    add walk-ins directly from the live board.
                  </span>
                </div>
              ) : (
                <div className="overflow-hidden rounded-xl border border-canvas-border bg-canvas-panel">
                  {activeRoster.length > 6 && (
                    <div className="border-b border-canvas-border px-3 py-2">
                      <div className="relative">
                        <Search
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={rosterSearch}
                          onChange={(event) => setRosterSearch(event.target.value)}
                          placeholder="Filter players..."
                          className="w-full rounded-lg border border-canvas-border bg-canvas py-1.5 pl-8 pr-3 text-xs text-ink placeholder:text-zinc-400 focus:border-ink focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <ul className="max-h-60 divide-y divide-canvas-border/70 overflow-y-auto">
                    {filteredRoster.length === 0 ? (
                      <li className="px-4 py-4 text-center text-xs text-ink-subtle">
                        No matching players found.
                      </li>
                    ) : (
                      filteredRoster.map((player) => {
                        const entry = rosterMap[player.id] ?? {
                          selected: false,
                          status: 'active' as SessionPlayerAvailability,
                        };
                        const savedLevel = player.sportLevels[sportId];
                        const inlineLevel = currentSportInlineLevels[player.id];
                        const isMissingLevel = savedLevel === undefined;

                        return (
                          <li
                            key={player.id}
                            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm transition-colors ${
                              entry.selected ? 'bg-canvas/70' : 'bg-canvas-panel'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <input
                                id={`roster-check-${player.id}`}
                                type="checkbox"
                                checked={entry.selected}
                                onChange={() => handleTogglePlayer(player.id)}
                                className="h-4 w-4 rounded border-zinc-300 text-stage focus:ring-stage"
                              />
                              <label
                                htmlFor={`roster-check-${player.id}`}
                                className="cursor-pointer truncate font-medium text-ink"
                              >
                                {player.name}
                              </label>
                              {!isMissingLevel ? (
                                <span className="shrink-0 rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                                  {formatLevelLabel(savedLevel, true)}
                                </span>
                              ) : (
                                <select
                                  value={inlineLevel ?? ''}
                                  onChange={(event) => {
                                    const val = event.target.value;
                                    handleSetInlineLevel(
                                      player.id,
                                      val === '' ? '' : (Number(val) as SkillTier),
                                    );
                                  }}
                                  aria-label={`Assign ${selectedSportDef.name} level for ${player.name}`}
                                  className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-semibold focus:outline-none ${
                                    inlineLevel
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                      : 'border-amber-300 bg-amber-50 text-amber-900'
                                  }`}
                                >
                                  <option value="">Set {selectedSportDef.name} level</option>
                                  {visibleTiers.map((tier) => (
                                    <option key={tier} value={tier}>
                                      {formatLevelLabel(tier)}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>

                            {entry.selected && (
                              <div
                                className="inline-flex shrink-0 rounded-lg border border-canvas-border bg-white p-0.5"
                                role="group"
                                aria-label={`${player.name} arrival status`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetPlayerStatus(player.id, 'active')
                                  }
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                    entry.status === 'active'
                                      ? 'bg-emerald-600 text-white'
                                      : 'text-ink-muted hover:text-ink'
                                  }`}
                                >
                                  Active
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSetPlayerStatus(player.id, 'away')
                                  }
                                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                    entry.status === 'away'
                                      ? 'bg-amber-500 text-white'
                                      : 'text-ink-muted hover:text-ink'
                                  }`}
                                >
                                  Away
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              )}
            </section>
          </div>

          {/* Modal Footer */}
          <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-canvas-border bg-canvas-panel px-5 py-3.5 sm:px-6">
            <span className="hidden text-xs font-medium text-ink-subtle sm:inline">
              {courtCount} {courtCount === 1 ? 'court' : 'courts'} ·{' '}
              {queueMode === 'paddle-stack' ? 'Paddle Stacking' : 'QM Skill-Band'}{' '}
              · {selectedCount} checked in
            </span>
            <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[42px] rounded-xl border border-canvas-border bg-canvas-panel px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-zinc-100 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 text-sm font-bold shadow-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${submitButtonClass}`}
              >
                {submitting ? (
                  <span>Starting...</span>
                ) : (
                  <>
                    {selectedCount > 0 ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>Start Session</span>
                  </>
                )}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
}

'use client';

import {
  formatLevelLabel,
  getVisibleSkillTiers,
  normalizeLevelForScale,
} from '@matchly/core';
import type {
  Club,
  Gender,
  Player,
  SkillTier,
  SportDefinition,
  SportId,
} from '@matchly/types';
import {
  Archive,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SportPill } from '@/components/SportPill';
import { parseBulkRosterText } from '@/lib/roster-import';

export interface RosterClientProps {
  club: Club;
  initialPlayers: Player[];
  enabledSports: SportDefinition[];
}

function buildDefaultLevels(
  sports: SportDefinition[],
  scale: Club['levelScale'],
): Record<string, SkillTier> {
  const defaultTier: SkillTier = 3;
  const normalized = normalizeLevelForScale(defaultTier, scale);
  const levels: Record<string, SkillTier> = {};
  for (const sport of sports) {
    levels[sport.id] = normalized;
  }
  return levels;
}

function GenderBadge({ gender }: { gender: Gender }) {
  const isFemale = gender === 'FEMALE';
  return (
    <span
      title={isFemale ? 'Female' : 'Male'}
      aria-label={isFemale ? 'Female' : 'Male'}
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[11px] font-bold leading-none ${
        isFemale
          ? 'border-orange-200 bg-orange-50 text-orange-800'
          : 'border-zinc-300 bg-zinc-100 text-zinc-700'
      }`}
    >
      {isFemale ? 'F' : 'M'}
    </span>
  );
}

export function RosterClient({
  club,
  initialPlayers,
  enabledSports,
}: RosterClientProps) {
  const visibleTiers = useMemo(
    () => getVisibleSkillTiers(club.levelScale),
    [club.levelScale],
  );

  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Quick-add form state
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState<Gender>('MALE');
  const [newDefaultActive, setNewDefaultActive] = useState(true);
  const [newLevels, setNewLevels] = useState<Record<string, SkillTier>>(() =>
    buildDefaultLevels(enabledSports, club.levelScale),
  );
  const [adding, setAdding] = useState(false);

  // Feedback banner
  const [feedback, setFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // Bulk import state
  const [importOpen, setImportOpen] = useState(false);
  const [importSportId, setImportSportId] = useState<SportId>(
    enabledSports[0]?.id ?? 'badminton',
  );
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);

  // Edit modal state
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [editName, setEditName] = useState('');
  const [editGender, setEditGender] = useState<Gender>('MALE');
  const [editDefaultActive, setEditDefaultActive] = useState(true);
  const [editLevels, setEditLevels] = useState<Record<string, SkillTier | ''>>(
    {},
  );
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Per-row busy state
  const [busyPlayerIds, setBusyPlayerIds] = useState<Record<string, boolean>>(
    {},
  );

  const parsedImport = useMemo(
    () => parseBulkRosterText(importText, club.levelScale),
    [importText, club.levelScale],
  );

  const activeCount = useMemo(
    () => players.filter((p) => !p.archived).length,
    [players],
  );
  const archivedCount = useMemo(
    () => players.filter((p) => p.archived).length,
    [players],
  );

  const filteredPlayers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return players
      .filter((player) => (showArchived ? true : !player.archived))
      .filter((player) =>
        query ? player.name.toLowerCase().includes(query) : true,
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [players, searchQuery, showArchived]);

  useEffect(() => {
    if (!editingPlayer) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !savingEdit) {
        setEditingPlayer(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingPlayer, savingEdit]);

  function openEditModal(player: Player) {
    setEditError(null);
    setEditingPlayer(player);
    setEditName(player.name);
    setEditGender(player.gender);
    setEditDefaultActive(player.defaultActive);
    const nextLevels: Record<string, SkillTier | ''> = {};
    for (const sport of enabledSports) {
      const existing = player.sportLevels[sport.id];
      nextLevels[sport.id] = existing
        ? normalizeLevelForScale(existing, club.levelScale)
        : '';
    }
    setEditLevels(nextLevels);
  }

  function formatPlayerTier(level: SkillTier | undefined): string {
    if (!level) return 'Unrated';
    const displayTier = normalizeLevelForScale(level, club.levelScale);
    return `${displayTier} · ${formatLevelLabel(displayTier, true)}`;
  }

  function setRowBusy(playerId: string, busy: boolean) {
    setBusyPlayerIds((current) => ({ ...current, [playerId]: busy }));
  }

  async function handleQuickAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFeedback({ kind: 'error', message: 'Enter a player name.' });
      return;
    }

    const sportLevels: Record<string, SkillTier> = {};
    for (const sport of enabledSports) {
      if (newLevels[sport.id]) {
        sportLevels[sport.id] = newLevels[sport.id];
      }
    }

    setAdding(true);
    try {
      const response = await fetch('/api/players', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          gender: newGender,
          defaultActive: newDefaultActive,
          sportLevels,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        player?: Player;
        error?: string;
      } | null;

      if (!response.ok || !payload?.player) {
        setFeedback({
          kind: 'error',
          message: payload?.error ?? 'Could not add player. Please try again.',
        });
        return;
      }

      setPlayers((current) => [...current, payload.player!]);
      setNewName('');
      setFeedback({
        kind: 'success',
        message: `Added ${payload.player.name} to the roster.`,
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Network error while adding player.',
      });
    } finally {
      setAdding(false);
    }
  }

  async function handleBulkImport() {
    setFeedback(null);
    if (parsedImport.errors.length > 0) {
      setFeedback({
        kind: 'error',
        message: 'Fix the highlighted import lines before importing.',
      });
      return;
    }
    if (parsedImport.rows.length === 0) {
      setFeedback({
        kind: 'error',
        message: 'Paste at least one player line formatted as "Name, M/F, Level".',
      });
      return;
    }

    setImporting(true);
    try {
      const response = await fetch('/api/players/import', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sportId: importSportId,
          rows: parsedImport.rows,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        players?: Player[];
        error?: string;
      } | null;

      if (!response.ok || !payload?.players) {
        setFeedback({
          kind: 'error',
          message: payload?.error ?? 'Could not import players.',
        });
        return;
      }

      setPlayers((current) => [...current, ...payload.players!]);
      setImportText('');
      setImportOpen(false);
      setFeedback({
        kind: 'success',
        message: `Imported ${payload.players.length} ${payload.players.length === 1 ? 'player' : 'players'}.`,
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Network error while importing players.',
      });
    } finally {
      setImporting(false);
    }
  }

  async function handleToggleDefaultActive(player: Player) {
    setFeedback(null);
    setRowBusy(player.id, true);
    try {
      const response = await fetch(`/api/players/${player.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ defaultActive: !player.defaultActive }),
      });
      const payload = (await response.json().catch(() => null)) as {
        player?: Player;
        error?: string;
      } | null;
      if (!response.ok || !payload?.player) {
        setFeedback({
          kind: 'error',
          message: payload?.error ?? 'Could not update player status.',
        });
        return;
      }
      setPlayers((current) =>
        current.map((p) => (p.id === player.id ? payload.player! : p)),
      );
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Network error while updating player.',
      });
    } finally {
      setRowBusy(player.id, false);
    }
  }

  async function handleArchive(player: Player) {
    setFeedback(null);
    setRowBusy(player.id, true);
    try {
      const response = await fetch(`/api/players/${player.id}`, {
        method: 'DELETE',
      });
      const payload = (await response.json().catch(() => null)) as {
        player?: Player;
        error?: string;
      } | null;
      if (!response.ok || !payload?.player) {
        setFeedback({
          kind: 'error',
          message: payload?.error ?? 'Could not archive player.',
        });
        return;
      }
      setPlayers((current) =>
        current.map((p) => (p.id === player.id ? payload.player! : p)),
      );
      setFeedback({
        kind: 'success',
        message: `Archived ${player.name}. Match history is preserved.`,
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Network error while archiving player.',
      });
    } finally {
      setRowBusy(player.id, false);
    }
  }

  async function handleRestore(player: Player) {
    setFeedback(null);
    setRowBusy(player.id, true);
    try {
      const response = await fetch(`/api/players/${player.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ archived: false }),
      });
      const payload = (await response.json().catch(() => null)) as {
        player?: Player;
        error?: string;
      } | null;
      if (!response.ok || !payload?.player) {
        setFeedback({
          kind: 'error',
          message: payload?.error ?? 'Could not restore player.',
        });
        return;
      }
      setPlayers((current) =>
        current.map((p) => (p.id === player.id ? payload.player! : p)),
      );
      setFeedback({
        kind: 'success',
        message: `Restored ${player.name} to the active roster.`,
      });
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Network error while restoring player.',
      });
    } finally {
      setRowBusy(player.id, false);
    }
  }

  async function handleSaveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingPlayer) return;
    setEditError(null);

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError('Player name cannot be empty.');
      return;
    }

    const sportLevels: Record<string, SkillTier> = {};
    for (const sport of enabledSports) {
      const selected = editLevels[sport.id];
      const existing = editingPlayer.sportLevels[sport.id];
      const existingNormalized = existing
        ? normalizeLevelForScale(existing, club.levelScale)
        : '';
      // Avoid overwriting a finer 7-tier stored value if unchanged in 4-tier view
      if (selected && selected !== existingNormalized) {
        sportLevels[sport.id] = selected;
      }
    }

    const patch: {
      name: string;
      gender: Gender;
      defaultActive: boolean;
      sportLevels?: Record<string, SkillTier>;
    } = {
      name: trimmedName,
      gender: editGender,
      defaultActive: editDefaultActive,
    };
    if (Object.keys(sportLevels).length > 0) {
      patch.sportLevels = sportLevels;
    }

    setSavingEdit(true);
    try {
      const response = await fetch(`/api/players/${editingPlayer.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const payload = (await response.json().catch(() => null)) as {
        player?: Player;
        error?: string;
      } | null;

      if (!response.ok || !payload?.player) {
        setEditError(payload?.error ?? 'Could not save player changes.');
        return;
      }

      setPlayers((current) =>
        current.map((p) => (p.id === editingPlayer.id ? payload.player! : p)),
      );
      setFeedback({
        kind: 'success',
        message: `Updated ${payload.player.name}.`,
      });
      setEditingPlayer(null);
    } catch {
      setEditError('Network error while saving changes.');
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="min-h-full">
      {/* Dark Split-Contrast Page Header Strip */}
      <section className="border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Club Management · {club.levelScale} scale
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Club Roster
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {enabledSports.map((sport) => (
                <SportPill
                  key={sport.id}
                  sportId={sport.id}
                  label={sport.name}
                  tone="dark"
                />
              ))}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                <Users className="h-3.5 w-3.5 text-zinc-400" />
                {activeCount} active
              </span>
              {archivedCount > 0 && (
                <span className="inline-flex items-center rounded-full border border-stage-border bg-stage-card/60 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                  {archivedCount} archived
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setImportOpen((open) => !open)}
            aria-expanded={importOpen}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-stage-border bg-stage-card px-4 py-2.5 text-sm font-semibold text-white hover:border-zinc-500 hover:bg-zinc-800 transition-colors"
          >
            <Upload className="h-4 w-4 text-badminton" />
            <span>{importOpen ? 'Close Import' : 'Bulk Import'}</span>
          </button>
        </div>
      </section>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        {feedback && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <span>{feedback.message}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick-Add Player Bar */}
        <section className="rounded-2xl border border-canvas-border bg-canvas-panel p-5 shadow-panel">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink-muted">
              Quick-Add Player
            </h2>
            <span className="text-xs text-ink-subtle">
              Gender badge is for QueueMaster reference only
            </span>
          </div>
          <form
            onSubmit={handleQuickAdd}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="w-full space-y-1 sm:w-auto sm:min-w-[200px] sm:flex-[2_1_220px]">
              <label
                htmlFor="quick-add-name"
                className="block text-xs font-semibold text-ink-muted"
              >
                Player Name
              </label>
              <input
                id="quick-add-name"
                type="text"
                required
                maxLength={100}
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="e.g. Jordan Rivera"
                className="h-10 w-full rounded-lg border border-canvas-border bg-canvas px-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <div className="w-full shrink-0 space-y-1 sm:w-28">
              <span className="block text-xs font-semibold text-ink-muted">
                Gender
              </span>
              <div
                className="grid h-10 grid-cols-2 rounded-lg border border-canvas-border bg-canvas p-0.5"
                role="group"
                aria-label="Player gender"
              >
                {(['MALE', 'FEMALE'] as const).map((value) => {
                  const selected = newGender === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setNewGender(value)}
                      aria-pressed={selected}
                      className={`rounded-md text-xs font-bold transition-colors ${
                        selected
                          ? 'bg-stage text-white shadow-sm'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {value === 'MALE' ? 'M' : 'F'}
                    </button>
                  );
                })}
              </div>
            </div>

            {enabledSports.map((sport) => (
              <div
                key={sport.id}
                className="w-full space-y-1 sm:w-auto sm:min-w-[160px] sm:flex-[1_1_170px]"
              >
                <label
                  htmlFor={`quick-add-level-${sport.id}`}
                  className="block text-xs font-semibold text-ink-muted"
                >
                  {sport.name} Level
                </label>
                <select
                  id={`quick-add-level-${sport.id}`}
                  value={newLevels[sport.id] ?? visibleTiers[0] ?? 3}
                  onChange={(event) =>
                    setNewLevels((current) => ({
                      ...current,
                      [sport.id]: Number(event.target.value) as SkillTier,
                    }))
                  }
                  className="h-10 w-full rounded-lg border border-canvas-border bg-canvas px-2.5 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                >
                  {visibleTiers.map((tier) => (
                    <option key={tier} value={tier}>
                      {tier} · {formatLevelLabel(tier)}
                    </option>
                  ))}
                </select>
              </div>
            ))}

            <div className="flex w-full shrink-0 items-center justify-between gap-3 sm:ml-auto sm:w-auto sm:justify-end">
              <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap text-xs font-medium text-ink-muted">
                <input
                  type="checkbox"
                  checked={newDefaultActive}
                  onChange={(event) => setNewDefaultActive(event.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 text-badminton focus:ring-badminton"
                />
                <span>Active default</span>
              </label>

              <button
                type="submit"
                disabled={adding}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-stage px-4 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>{adding ? 'Adding...' : 'Add'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Collapsible Bulk Paste Import Panel */}
        {importOpen && (
          <section className="rounded-2xl border border-canvas-border bg-canvas-panel p-5 shadow-panel space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-ink">
                  Bulk Paste Import
                </h2>
                <p className="text-xs text-ink-muted">
                  One player per line formatted as{' '}
                  <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    Name, M/F, Level
                  </code>{' '}
                  (accepts 1–7 or labels like Int, Adv).
                </p>
              </div>

              {enabledSports.length > 1 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="import-sport-select"
                    className="text-xs font-semibold text-ink-muted"
                  >
                    Rate for sport:
                  </label>
                  <select
                    id="import-sport-select"
                    value={importSportId}
                    onChange={(event) =>
                      setImportSportId(event.target.value as SportId)
                    }
                    className="h-9 rounded-lg border border-canvas-border bg-canvas px-2.5 text-sm font-medium text-ink focus:border-ink focus:outline-none"
                  >
                    {enabledSports.map((sport) => (
                      <option key={sport.id} value={sport.id}>
                        {sport.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <textarea
              rows={5}
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              placeholder={`Alex Rivera, M, 4\nMaya Chen, F, Adv\nSam Patel, M, 3`}
              className="w-full rounded-xl border border-canvas-border bg-canvas p-3 font-mono text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
            />

            {parsedImport.errors.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 space-y-1"
              >
                <p className="font-semibold">
                  Fix {parsedImport.errors.length}{' '}
                  {parsedImport.errors.length === 1 ? 'line' : 'lines'} before
                  importing:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {parsedImport.errors.slice(0, 6).map((err) => (
                    <li key={err.lineNumber}>
                      Line {err.lineNumber} ({err.raw}): {err.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-ink-muted">
                {parsedImport.rows.length}{' '}
                {parsedImport.rows.length === 1 ? 'player' : 'players'} ready to
                import
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportText('');
                    setImportOpen(false);
                  }}
                  className="rounded-lg border border-canvas-border bg-canvas px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    importing ||
                    parsedImport.rows.length === 0 ||
                    parsedImport.errors.length > 0
                  }
                  onClick={handleBulkImport}
                  className="inline-flex items-center gap-2 rounded-lg bg-stage px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-50 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>
                    {importing
                      ? 'Importing...'
                      : `Import ${parsedImport.rows.length || ''} ${
                          parsedImport.rows.length === 1 ? 'Player' : 'Players'
                        }`.trim()}
                  </span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Roster Table Card */}
        <section className="overflow-hidden rounded-2xl border border-canvas-border bg-canvas-panel shadow-panel">
          <div className="flex flex-col gap-3 border-b border-canvas-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search players..."
                aria-label="Search players"
                className="h-9 w-full rounded-lg border border-canvas-border bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink-muted">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-ink focus:ring-ink"
              />
              <span>Show archived ({archivedCount})</span>
            </label>
          </div>

          {filteredPlayers.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Users className="mx-auto mb-3 h-8 w-8 text-zinc-300" />
              <p className="text-sm font-semibold text-ink">
                {players.length === 0
                  ? 'No players in your roster yet'
                  : 'No matching players'}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {players.length === 0
                  ? 'Use Quick-Add above or paste a list with Bulk Import.'
                  : 'Try adjusting your search or archived filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-canvas-border text-sm">
                <thead className="bg-canvas text-left text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  <tr>
                    <th className="px-5 py-3">Player</th>
                    {enabledSports.map((sport) => (
                      <th key={sport.id} className="px-4 py-3">
                        {sport.name}
                      </th>
                    ))}
                    <th className="px-4 py-3">Default Active</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-canvas-border bg-canvas-panel">
                  {filteredPlayers.map((player) => {
                    const busy = Boolean(busyPlayerIds[player.id]);
                    return (
                      <tr
                        key={player.id}
                        className={`transition-colors ${
                          player.archived
                            ? 'bg-zinc-50/80 text-ink-subtle'
                            : 'hover:bg-canvas/70'
                        }`}
                      >
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <GenderBadge gender={player.gender} />
                            <span className="font-semibold text-ink">
                              {player.name}
                            </span>
                            {player.archived && (
                              <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                                Archived
                              </span>
                            )}
                          </div>
                        </td>

                        {enabledSports.map((sport) => {
                          const rawLevel = player.sportLevels[sport.id];
                          const isPickleball = sport.accentTheme === 'clay';
                          return (
                            <td
                              key={sport.id}
                              className="px-4 py-3.5 whitespace-nowrap"
                            >
                              {rawLevel ? (
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                    isPickleball
                                      ? 'border-orange-200 bg-orange-50 text-orange-800'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  {formatPlayerTier(rawLevel)}
                                </span>
                              ) : (
                                <span className="text-xs text-ink-subtle">
                                  Unrated
                                </span>
                              )}
                            </td>
                          );
                        })}

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busy || player.archived}
                            onClick={() => handleToggleDefaultActive(player)}
                            aria-pressed={player.defaultActive}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                              player.defaultActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-zinc-200 bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                            }`}
                          >
                            {player.defaultActive && (
                              <Check className="h-3 w-3 stroke-[3]" />
                            )}
                            <span>
                              {player.defaultActive ? 'Active' : 'Inactive'}
                            </span>
                          </button>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditModal(player)}
                              className="inline-flex items-center gap-1 rounded-lg border border-canvas-border bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-zinc-400 disabled:opacity-50 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            {player.archived ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRestore(player)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Restore</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleArchive(player)}
                                className="inline-flex items-center gap-1 rounded-lg border border-canvas-border bg-canvas px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 transition-colors"
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>Archive</span>
                              </button>
                            )}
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
      </div>

      {/* Inline Edit Player Modal */}
      {editingPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-player-title"
          onClick={() => {
            if (!savingEdit) setEditingPlayer(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-canvas-border bg-canvas-panel p-6 shadow-stage"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="edit-player-title"
                  className="text-lg font-bold text-ink"
                >
                  Edit Player
                </h2>
                <p className="text-xs text-ink-muted">
                  Update profile details and per-sport skill ratings.
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingPlayer(null)}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-ink-subtle hover:bg-canvas hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                {editError}
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="edit-player-name"
                  className="block text-xs font-semibold text-ink"
                >
                  Player Name
                </label>
                <input
                  id="edit-player-name"
                  type="text"
                  required
                  maxLength={100}
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className="h-10 w-full rounded-lg border border-canvas-border bg-canvas px-3 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-semibold text-ink">
                  Gender
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(['MALE', 'FEMALE'] as const).map((value) => {
                    const selected = editGender === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setEditGender(value)}
                        aria-pressed={selected}
                        className={`h-10 rounded-lg border text-xs font-bold transition-colors ${
                          selected
                            ? 'border-ink bg-stage text-white'
                            : 'border-canvas-border bg-canvas text-ink-muted hover:text-ink'
                        }`}
                      >
                        {value === 'MALE' ? 'M · Male' : 'F · Female'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {enabledSports.map((sport) => (
                <div key={sport.id} className="space-y-1">
                  <label
                    htmlFor={`edit-level-${sport.id}`}
                    className="block text-xs font-semibold text-ink"
                  >
                    {sport.name} Skill Level
                  </label>
                  <select
                    id={`edit-level-${sport.id}`}
                    value={editLevels[sport.id] ?? ''}
                    onChange={(event) => {
                      const val = event.target.value;
                      setEditLevels((current) => ({
                        ...current,
                        [sport.id]: val ? (Number(val) as SkillTier) : '',
                      }));
                    }}
                    className="h-10 w-full rounded-lg border border-canvas-border bg-canvas px-3 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                  >
                    {!editingPlayer.sportLevels[sport.id] && (
                      <option value="">Unrated</option>
                    )}
                    {visibleTiers.map((tier) => (
                      <option key={tier} value={tier}>
                        {tier} · {formatLevelLabel(tier)}
                      </option>
                    ))}
                  </select>
                </div>
              ))}

              <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={editDefaultActive}
                  onChange={(event) =>
                    setEditDefaultActive(event.target.checked)
                  }
                  className="h-4 w-4 rounded border-zinc-300 text-badminton focus:ring-badminton"
                />
                <span>Active by default for new sessions</span>
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-canvas-border pt-4">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingPlayer(null)}
                  className="rounded-lg border border-canvas-border bg-canvas px-4 py-2 text-sm font-medium text-ink-muted hover:text-ink transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-stage px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

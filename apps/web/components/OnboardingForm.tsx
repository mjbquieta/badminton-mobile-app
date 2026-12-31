'use client';

import type { LevelScale, SportDefinition, SportId } from '@matchly/types';
import { ArrowRight, Check, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CourtDiagram } from '@/components/CourtDiagram';
import { LevelScaleBreakdown } from '@/components/LevelScaleBreakdown';
import { authClient } from '@/lib/auth-client';

export interface OnboardingFormProps {
  initialClubName: string;
  sports: SportDefinition[];
}

const COURT_PRESETS = [1, 2, 3] as const;

export function OnboardingForm({
  initialClubName,
  sports,
}: OnboardingFormProps) {
  const router = useRouter();
  const [name, setName] = useState(initialClubName);
  const [enabledSports, setEnabledSports] = useState<SportId[]>(() =>
    sports.map((sport) => sport.id),
  );
  const [levelScale, setLevelScale] = useState<LevelScale>('7-tier');
  const [defaultCourtCount, setDefaultCourtCount] = useState<number>(2);
  const [customCourtInput, setCustomCourtInput] = useState<string>('4');
  const [customCourtMode, setCustomCourtMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSport(sportId: SportId) {
    setError(null);
    setEnabledSports((current) => {
      if (current.includes(sportId)) {
        return current.filter((id) => id !== sportId);
      }
      return [...current, sportId];
    });
  }

  function handlePresetSelect(count: number) {
    setError(null);
    setCustomCourtMode(false);
    setDefaultCourtCount(count);
  }

  function handleFourPlusSelect() {
    setError(null);
    setCustomCourtMode(true);
    const nextCount = defaultCourtCount >= 4 ? defaultCourtCount : 4;
    setDefaultCourtCount(nextCount);
    setCustomCourtInput(String(nextCount));
  }

  async function handleSignOut() {
    setSigningOut(true);
    setError(null);
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        setError(result.error.message || 'Sign out failed. Please try again.');
        return;
      }
      router.push('/login');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Sign out failed. Please try again.',
      );
    } finally {
      setSigningOut(false);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Club name is required.');
      return;
    }
    if (enabledSports.length === 0) {
      setError('Select at least one sport for your club.');
      return;
    }
    if (
      !Number.isInteger(defaultCourtCount) ||
      defaultCourtCount < 1 ||
      defaultCourtCount > 20
    ) {
      setError('Default court count must be a whole number between 1 and 20.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/club', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          enabledSports,
          levelScale,
          defaultCourtCount,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { error?: string }
        | null;

      if (!response.ok) {
        setError(
          payload?.error || 'Could not save club setup. Please try again.',
        );
        return;
      }

      router.push('/sessions');
      router.refresh();
    } catch {
      setError('Network error while saving club setup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const isFourPlusActive = customCourtMode || defaultCourtCount >= 4;

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-bold tracking-tight text-white hover:text-zinc-200 transition-colors"
          >
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-badminton" />
              <span className="h-2.5 w-2.5 rounded-full bg-pickleball" />
            </span>
            <span className="text-lg">Matchly</span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center rounded-full border border-stage-border bg-stage-card px-3 py-1 text-xs font-medium text-zinc-300">
              Step 1 of 1 · Club Setup
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut || submitting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stage-border bg-stage-card px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-start justify-center px-4 py-10 sm:py-14">
        <div className="w-full max-w-2xl">
          <div className="mb-8 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-subtle">
              Quick Club Setup
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-ink">
              Configure your courts
            </h1>
            <p className="text-sm sm:text-base text-ink-muted">
              Choose the sports you run, how you rate players, and your default
              court count. You can update these anytime in Settings.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-canvas-border bg-canvas-panel p-6 sm:p-8 shadow-panel space-y-8"
          >
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
              >
                {error}
              </div>
            )}

            {/* Club Name */}
            <div className="space-y-2">
              <label
                htmlFor="club-name"
                className="block text-sm font-semibold text-ink"
              >
                Club Name
              </label>
              <input
                id="club-name"
                name="name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(event) => {
                  setError(null);
                  setName(event.target.value);
                }}
                placeholder="e.g. Metro Rally Club"
                className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            {/* Enabled Sports */}
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">
                Enabled Sports
              </legend>
              <p className="text-xs text-ink-muted">
                Pick Badminton, Pickleball, or both.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {sports.map((sport) => {
                  const selected = enabledSports.includes(sport.id);
                  const isClay = sport.accentTheme === 'clay';
                  const defaultModeLabel =
                    sport.defaultQueueMode === 'paddle-stack'
                      ? 'Paddle stack default'
                      : 'Skill-band default';

                  return (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => toggleSport(sport.id)}
                      aria-pressed={selected}
                      className={`group relative rounded-xl border p-4 text-left transition-all ${
                        selected
                          ? isClay
                            ? 'border-pickleball bg-orange-50/40 ring-1 ring-pickleball'
                            : 'border-badminton bg-emerald-50/40 ring-1 ring-badminton'
                          : 'border-canvas-border bg-canvas hover:border-zinc-400'
                      }`}
                    >
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              isClay ? 'bg-pickleball' : 'bg-badminton'
                            }`}
                          />
                          <span className="text-sm font-bold text-ink">
                            {sport.name}
                          </span>
                        </div>
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                            selected
                              ? isClay
                                ? 'border-pickleball bg-pickleball text-white'
                                : 'border-badminton bg-badminton text-stage'
                              : 'border-zinc-300 bg-white'
                          }`}
                          aria-hidden="true"
                        >
                          {selected && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      </div>

                      <CourtDiagram
                        sportId={sport.id}
                        className="w-full h-auto rounded-lg mb-3"
                      />

                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>{defaultModeLabel}</span>
                        <span className="font-medium text-ink">
                          {sport.defaultTargetScore}-pt
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Level Scale */}
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">
                Skill Level Scale
              </legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    value: '7-tier' as const,
                    title: '7-tier (Default)',
                    detail: 'Beginner through Pro with High sub-tiers.',
                  },
                  {
                    value: '4-tier' as const,
                    title: '4-tier (Simplified)',
                    detail: 'Beginner, Intermediate, Advanced, and Pro.',
                  },
                ].map((option) => {
                  const active = levelScale === option.value;
                  return (
                    <label
                      key={option.value}
                      className={`cursor-pointer rounded-xl border p-4 transition-all focus-within:ring-2 focus-within:ring-ink/25 ${
                        active
                          ? 'border-ink bg-stage text-white'
                          : 'border-canvas-border bg-canvas text-ink hover:border-zinc-400'
                      }`}
                    >
                      <input
                        type="radio"
                        name="levelScale"
                        value={option.value}
                        checked={active}
                        onChange={() => setLevelScale(option.value)}
                        className="sr-only"
                      />
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-sm font-semibold">
                          {option.title}
                        </span>
                        <span
                          className={`h-4 w-4 rounded-full border flex items-center justify-center ${
                            active
                              ? 'border-badminton bg-badminton'
                              : 'border-zinc-400'
                          }`}
                          aria-hidden="true"
                        >
                          {active && (
                            <span className="h-1.5 w-1.5 rounded-full bg-stage" />
                          )}
                        </span>
                      </div>
                      <p
                        className={`text-xs leading-relaxed ${
                          active ? 'text-zinc-300' : 'text-ink-muted'
                        }`}
                      >
                        {option.detail}
                      </p>
                    </label>
                  );
                })}
              </div>
              <LevelScaleBreakdown levelScale={levelScale} />
            </fieldset>

            {/* Default Court Count */}
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">
                Default Court Count
              </legend>
              <div className="flex flex-wrap items-center gap-2.5">
                {COURT_PRESETS.map((count) => {
                  const active = !isFourPlusActive && defaultCourtCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => handlePresetSelect(count)}
                      aria-pressed={active}
                      className={`h-11 min-w-[64px] rounded-lg border px-4 text-sm font-semibold transition-colors ${
                        active
                          ? 'border-ink bg-stage text-white'
                          : 'border-canvas-border bg-canvas text-ink hover:border-zinc-400'
                      }`}
                    >
                      {count}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={handleFourPlusSelect}
                  aria-pressed={isFourPlusActive}
                  className={`h-11 min-w-[64px] rounded-lg border px-4 text-sm font-semibold transition-colors ${
                    isFourPlusActive
                      ? 'border-ink bg-stage text-white'
                      : 'border-canvas-border bg-canvas text-ink hover:border-zinc-400'
                  }`}
                >
                  4+
                </button>

                {isFourPlusActive && (
                  <div className="flex items-center gap-2 ml-1">
                    <label
                      htmlFor="custom-court-count"
                      className="text-xs font-medium text-ink-muted"
                    >
                      Courts:
                    </label>
                    <input
                      id="custom-court-count"
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={customCourtInput}
                      onChange={(event) => {
                        setError(null);
                        const raw = event.target.value;
                        setCustomCourtInput(raw);
                        const parsed = Number(raw);
                        setDefaultCourtCount(
                          raw.trim() === '' ? Number.NaN : parsed,
                        );
                      }}
                      className="h-11 w-20 rounded-lg border border-canvas-border bg-canvas px-3 text-sm font-semibold text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                )}
              </div>
              <p className="text-xs text-ink-muted">
                {Number.isInteger(defaultCourtCount) && defaultCourtCount >= 1
                  ? `New sessions start with ${defaultCourtCount} ${defaultCourtCount === 1 ? 'court' : 'courts'} (up to 20).`
                  : 'Enter a whole number of courts between 1 and 20.'}
              </p>
            </fieldset>

            <div className="pt-2 border-t border-canvas-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-xs text-ink-subtle">
                Ready to add players and launch your first live session.
              </p>
              <button
                type="submit"
                disabled={submitting || signingOut}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-stage px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
              >
                <span>{submitting ? 'Creating Club...' : 'Launch Matchly'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}

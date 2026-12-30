'use client';

import type {
  Club,
  LevelScale,
  SportDefinition,
  SportId,
} from '@matchly/types';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Save,
  Settings as SettingsIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CourtDiagram } from '@/components/CourtDiagram';
import { LevelScaleBreakdown } from '@/components/LevelScaleBreakdown';
import { SportPill } from '@/components/SportPill';
import { authClient } from '@/lib/auth-client';

export interface SettingsClientProps {
  club: Club;
  userEmail: string;
  sports: SportDefinition[];
}

const COURT_PRESETS = [1, 2, 3] as const;

export function SettingsClient({
  club,
  userEmail,
  sports,
}: SettingsClientProps) {
  const router = useRouter();

  // Club settings form state
  const [name, setName] = useState(club.name);
  const [enabledSports, setEnabledSports] = useState<SportId[]>(
    club.enabledSports,
  );
  const [levelScale, setLevelScale] = useState<LevelScale>(club.levelScale);
  const [defaultCourtCount, setDefaultCourtCount] = useState<number>(
    club.defaultCourtCount,
  );
  const [customCourtMode, setCustomCourtMode] = useState<boolean>(
    club.defaultCourtCount >= 4,
  );
  const [customCourtInput, setCustomCourtInput] = useState<string>(
    club.defaultCourtCount >= 4 ? String(club.defaultCourtCount) : '4',
  );
  const [savingClub, setSavingClub] = useState(false);
  const [clubFeedback, setClubFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const isFourPlusActive = customCourtMode || defaultCourtCount >= 4;

  function toggleSport(sportId: SportId) {
    setClubFeedback(null);
    setEnabledSports((current) =>
      current.includes(sportId)
        ? current.filter((id) => id !== sportId)
        : [...current, sportId],
    );
  }

  function handlePresetSelect(count: number) {
    setClubFeedback(null);
    setCustomCourtMode(false);
    setDefaultCourtCount(count);
  }

  function handleFourPlusSelect() {
    setClubFeedback(null);
    setCustomCourtMode(true);
    const next = defaultCourtCount >= 4 ? defaultCourtCount : 4;
    setDefaultCourtCount(next);
    setCustomCourtInput(String(next));
  }

  async function handleSaveClub(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClubFeedback(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setClubFeedback({ kind: 'error', message: 'Club name is required.' });
      return;
    }
    if (enabledSports.length === 0) {
      setClubFeedback({
        kind: 'error',
        message: 'Select at least one enabled sport.',
      });
      return;
    }
    if (
      !Number.isInteger(defaultCourtCount) ||
      defaultCourtCount < 1 ||
      defaultCourtCount > 20
    ) {
      setClubFeedback({
        kind: 'error',
        message: 'Default court count must be a whole number between 1 and 20.',
      });
      return;
    }

    setSavingClub(true);
    try {
      const response = await fetch('/api/club', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          enabledSports,
          levelScale,
          defaultCourtCount,
        }),
      });
      const payload = (await response.json().catch(() => null)) as {
        club?: Club;
        error?: string;
      } | null;

      if (!response.ok || !payload?.club) {
        setClubFeedback({
          kind: 'error',
          message:
            payload?.error ?? 'Could not save club settings. Please try again.',
        });
        return;
      }

      setName(payload.club.name);
      setEnabledSports(payload.club.enabledSports);
      setLevelScale(payload.club.levelScale);
      setDefaultCourtCount(payload.club.defaultCourtCount);
      setClubFeedback({
        kind: 'success',
        message: 'Club settings saved.',
      });
      router.refresh();
    } catch {
      setClubFeedback({
        kind: 'error',
        message: 'Network error while saving club settings.',
      });
    } finally {
      setSavingClub(false);
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordFeedback(null);

    if (!currentPassword) {
      setPasswordFeedback({
        kind: 'error',
        message: 'Enter your current password.',
      });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordFeedback({
        kind: 'error',
        message: 'New password must be at least 8 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        kind: 'error',
        message: 'New passwords do not match.',
      });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordFeedback({
        kind: 'error',
        message: 'Choose a new password different from your current password.',
      });
      return;
    }

    setChangingPassword(true);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      });

      if (result?.error) {
        setPasswordFeedback({
          kind: 'error',
          message:
            result.error.message ||
            'Could not update password. Check your current password and try again.',
        });
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({
        kind: 'success',
        message: revokeOtherSessions
          ? 'Password updated and other sessions signed out.'
          : 'Password updated successfully.',
      });
    } catch (error) {
      setPasswordFeedback({
        kind: 'error',
        message:
          error instanceof Error && error.message
            ? error.message
            : 'Could not update password. Please try again.',
      });
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="min-h-full">
      {/* Dark Split-Contrast Page Header Strip */}
      <section className="border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-end sm:justify-between sm:px-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
              Club Configuration
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Settings
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                <SettingsIcon className="h-3.5 w-3.5 text-zinc-400" />
                {defaultCourtCount} default{' '}
                {defaultCourtCount === 1 ? 'court' : 'courts'}
              </span>
              <span className="inline-flex items-center rounded-full border border-stage-border bg-stage-card px-2.5 py-0.5 text-xs font-medium text-zinc-200">
                {levelScale} scale
              </span>
              {sports
                .filter((s) => enabledSports.includes(s.id))
                .map((sport) => (
                  <SportPill
                    key={sport.id}
                    sportId={sport.id}
                    label={sport.name}
                    tone="dark"
                  />
                ))}
            </div>
          </div>
          <p className="text-xs text-zinc-400">{userEmail}</p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Club Profile & Courts Card */}
        <section className="rounded-2xl border border-canvas-border bg-canvas-panel p-6 sm:p-8 shadow-panel">
          <div className="mb-6 space-y-1">
            <h2 className="text-lg font-bold text-ink">Club &amp; Courts</h2>
            <p className="text-sm text-ink-muted">
              Update your club identity, enabled sports, skill scale, and
              default court count for new sessions.
            </p>
          </div>

          {clubFeedback && (
            <div
              role={clubFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`mb-6 rounded-xl border px-4 py-3 text-sm font-medium ${
                clubFeedback.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {clubFeedback.message}
            </div>
          )}

          <form onSubmit={handleSaveClub} className="space-y-8">
            <div className="space-y-2">
              <label
                htmlFor="settings-club-name"
                className="block text-sm font-semibold text-ink"
              >
                Club Name
              </label>
              <input
                id="settings-club-name"
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(event) => {
                  setClubFeedback(null);
                  setName(event.target.value);
                }}
                className="w-full max-w-md rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">
                Enabled Sports
              </legend>
              <p className="text-xs text-ink-muted">
                Keep at least one sport active. Existing match history is never
                deleted when toggling sports.
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {sports.map((sport) => {
                  const selected = enabledSports.includes(sport.id);
                  const isClay = sport.accentTheme === 'clay';
                  return (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => toggleSport(sport.id)}
                      aria-pressed={selected}
                      className={`rounded-xl border p-4 text-left transition-all ${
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
                        className="mb-3 h-auto w-full rounded-lg"
                      />
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span>
                          {sport.defaultQueueMode === 'paddle-stack'
                            ? 'Paddle stack default'
                            : 'Skill-band default'}
                        </span>
                        <span className="font-semibold text-ink">
                          {sport.defaultTargetScore}-pt
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-ink">
                Skill Level Scale
              </legend>
              <p className="text-xs text-ink-muted">
                Switching scales only changes picker display — stored 7-tier
                player ratings remain intact.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                        name="settings-level-scale"
                        value={option.value}
                        checked={active}
                        onChange={() => {
                          setClubFeedback(null);
                          setLevelScale(option.value);
                        }}
                        className="sr-only"
                      />
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {option.title}
                        </span>
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full border ${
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
                  <div className="ml-1 flex items-center gap-2">
                    <label
                      htmlFor="settings-custom-courts"
                      className="text-xs font-medium text-ink-muted"
                    >
                      Courts:
                    </label>
                    <input
                      id="settings-custom-courts"
                      type="number"
                      min={1}
                      max={20}
                      step={1}
                      value={customCourtInput}
                      onChange={(event) => {
                        setClubFeedback(null);
                        const raw = event.target.value;
                        setCustomCourtInput(raw);
                        setDefaultCourtCount(
                          raw.trim() === '' ? Number.NaN : Number(raw),
                        );
                      }}
                      className="h-11 w-20 rounded-lg border border-canvas-border bg-canvas px-3 text-sm font-semibold text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                    />
                  </div>
                )}
              </div>
            </fieldset>

            <div className="flex items-center justify-end border-t border-canvas-border pt-5">
              <button
                type="submit"
                disabled={savingClub}
                className="inline-flex items-center gap-2 rounded-lg bg-stage px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
              >
                <Save className="h-4 w-4" />
                <span>{savingClub ? 'Saving...' : 'Save Club Settings'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Change Password Card */}
        <section className="rounded-2xl border border-canvas-border bg-canvas-panel p-6 sm:p-8 shadow-panel">
          <div className="mb-6 flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-canvas-border bg-canvas text-ink">
              <KeyRound className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-ink">Change Password</h2>
              <p className="text-sm text-ink-muted">
                Update the QueueMaster password for{' '}
                <span className="font-semibold text-ink">{userEmail}</span>.
              </p>
            </div>
          </div>

          {passwordFeedback && (
            <div
              role={passwordFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
                passwordFeedback.kind === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {passwordFeedback.message}
            </div>
          )}

          <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="current-password"
                className="block text-sm font-semibold text-ink"
              >
                Current Password
              </label>
              <div className="relative">
                <input
                  id="current-password"
                  type={showCurrentPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => {
                    setPasswordFeedback(null);
                    setCurrentPassword(event.target.value);
                  }}
                  className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 pr-10 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((v) => !v)}
                  aria-label={
                    showCurrentPassword
                      ? 'Hide current password'
                      : 'Show current password'
                  }
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-subtle hover:text-ink"
                >
                  {showCurrentPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-password"
                className="block text-sm font-semibold text-ink"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => {
                    setPasswordFeedback(null);
                    setNewPassword(event.target.value);
                  }}
                  placeholder="At least 8 characters"
                  className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 pr-10 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((v) => !v)}
                  aria-label={
                    showNewPassword ? 'Hide new password' : 'Show new password'
                  }
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-subtle hover:text-ink"
                >
                  {showNewPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-new-password"
                className="block text-sm font-semibold text-ink"
              >
                Confirm New Password
              </label>
              <input
                id="confirm-new-password"
                type={showNewPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(event) => {
                  setPasswordFeedback(null);
                  setConfirmPassword(event.target.value);
                }}
                className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 text-sm text-ink focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-medium text-ink-muted">
              <input
                type="checkbox"
                checked={revokeOtherSessions}
                onChange={(event) =>
                  setRevokeOtherSessions(event.target.checked)
                }
                className="h-4 w-4 rounded border-zinc-300 text-ink focus:ring-ink"
              />
              <span>Sign out other devices after changing password</span>
            </label>

            <div className="pt-2">
              <button
                type="submit"
                disabled={changingPassword}
                className="inline-flex items-center gap-2 rounded-lg border border-canvas-border bg-canvas px-5 py-2.5 text-sm font-semibold text-ink hover:border-ink hover:bg-stage hover:text-white disabled:opacity-60 transition-colors"
              >
                <KeyRound className="h-4 w-4" />
                <span>
                  {changingPassword ? 'Updating...' : 'Update Password'}
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

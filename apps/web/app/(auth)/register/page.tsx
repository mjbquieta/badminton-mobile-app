'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

const MIN_PASSWORD_LENGTH = 8;

export default function RegisterPage() {
  const router = useRouter();
  const [clubName, setClubName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedClubName = clubName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedClubName) {
      setError('Enter your club name.');
      return;
    }
    if (!trimmedEmail) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signUp.email({
        email: trimmedEmail,
        password,
        name: trimmedClubName,
      });

      if (result?.error) {
        setError(
          result.error.message ||
            'Could not create your account. Please try again.',
        );
        return;
      }

      router.push(
        `/onboarding?clubName=${encodeURIComponent(trimmedClubName)}`,
      );
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not create your account. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-canvas-border bg-canvas-panel p-7 sm:p-8 shadow-panel space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold tracking-tight text-ink">
          Create your club account
        </h2>
        <p className="text-sm text-ink-muted">
          Set up your sports and courts immediately, with no email verification
          wait.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="register-club-name"
            className="block text-sm font-medium text-ink"
          >
            Club Name
          </label>
          <input
            id="register-club-name"
            name="clubName"
            type="text"
            autoComplete="organization"
            required
            maxLength={120}
            value={clubName}
            onChange={(event) => {
              setError(null);
              setClubName(event.target.value);
            }}
            placeholder="e.g. Metro Rally Club"
            className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setError(null);
              setEmail(event.target.value);
            }}
            placeholder="qm@yourclub.com"
            className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="register-password"
            className="block text-sm font-medium text-ink"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="register-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              minLength={MIN_PASSWORD_LENGTH}
              required
              value={password}
              onChange={(event) => {
                setError(null);
                setPassword(event.target.value);
              }}
              placeholder="At least 8 characters"
              className="w-full rounded-lg border border-canvas-border bg-canvas px-3.5 py-2.5 pr-10 text-sm text-ink placeholder:text-ink-subtle focus:border-ink focus:bg-canvas-panel focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-ink-subtle hover:text-ink transition-colors"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          <p className="text-xs text-ink-subtle">Minimum 8 characters.</p>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-badminton px-5 py-2.5 text-sm font-semibold text-stage hover:bg-badminton-dark disabled:opacity-60 transition-colors"
        >
          <span>{submitting ? 'Creating Account...' : 'Continue to Court Setup'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="text-center text-sm text-ink-muted">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-semibold text-ink underline underline-offset-4 hover:text-badminton-dark transition-colors"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter both your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (result?.error) {
        setError(
          result.error.message || 'Invalid email or password. Please try again.',
        );
        return;
      }

      let nextRoute = '/sessions';
      try {
        const clubRes = await fetch('/api/club', { cache: 'no-store' });
        if (clubRes.ok) {
          const data = (await clubRes.json()) as { club?: unknown };
          if (!data.club) {
            nextRoute = '/onboarding';
          }
        }
      } catch {
        // Fall back to /sessions, where the app layout enforces onboarding.
      }

      router.push(nextRoute);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Sign in failed. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-canvas-border bg-canvas-panel p-7 sm:p-8 shadow-panel space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold tracking-tight text-ink">
          Sign in to Matchly
        </h2>
        <p className="text-sm text-ink-muted">
          Open your club&apos;s live queueing console.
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
            htmlFor="login-email"
            className="block text-sm font-medium text-ink"
          >
            Email
          </label>
          <input
            id="login-email"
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
            htmlFor="login-password"
            className="block text-sm font-medium text-ink"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => {
                setError(null);
                setPassword(event.target.value);
              }}
              placeholder="Enter your password"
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
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-stage px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
        >
          <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="text-center text-sm text-ink-muted">
        New club?{' '}
        <Link
          href="/register"
          className="font-semibold text-ink underline underline-offset-4 hover:text-badminton-dark transition-colors"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}

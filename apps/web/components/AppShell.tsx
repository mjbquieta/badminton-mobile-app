'use client';

import type { Club } from '@matchly/types';
import {
  LayoutGrid,
  LogOut,
  Menu,
  Settings,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

const NAV_ITEMS = [
  { href: '/sessions', label: 'Sessions', icon: LayoutGrid },
  { href: '/roster', label: 'Roster', icon: Users },
  { href: '/history', label: 'History', icon: Trophy },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export interface AppShellProps {
  club: Club;
  children: React.ReactNode;
}

export function AppShell({ club, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const hasBadminton = club.enabledSports.includes('badminton');
  const hasPickleball = club.enabledSports.includes('pickleball');

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      const result = await authClient.signOut();
      if (result?.error) {
        setSignOutError(
          result.error.message || 'Sign out failed. Please try again.',
        );
        return;
      }
      router.push('/login');
      router.refresh();
    } catch (error) {
      setSignOutError(
        error instanceof Error && error.message
          ? error.message
          : 'Sign out failed. Please try again.',
      );
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-40 border-b border-stage-border bg-stage text-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/sessions"
              className="flex items-center gap-2.5 shrink-0 font-bold tracking-tight text-white hover:text-zinc-200 transition-colors"
            >
              <span className="flex items-center gap-1" aria-hidden="true">
                {hasBadminton && (
                  <span className="h-2.5 w-2.5 rounded-full bg-badminton" />
                )}
                {hasPickleball && (
                  <span className="h-2.5 w-2.5 rounded-full bg-pickleball" />
                )}
                {!hasBadminton && !hasPickleball && (
                  <span className="h-2.5 w-2.5 rounded-full bg-badminton" />
                )}
              </span>
              <span className="text-lg">Matchly</span>
            </Link>
            <span
              className="hidden sm:inline-block h-4 w-px bg-stage-border shrink-0"
              aria-hidden="true"
            />
            <span className="hidden sm:inline-block truncate rounded-md border border-stage-border bg-stage-card px-2.5 py-1 text-xs font-medium text-zinc-200">
              {club.name}
            </span>
          </div>

          <nav
            className="hidden md:flex items-center gap-1"
            aria-label="Primary navigation"
          >
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const isActive =
                pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-stage-card text-white border border-stage-border'
                      : 'text-zinc-400 hover:bg-stage-card/60 hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </Link>
              );
            })}
            <span
              className="mx-2 h-5 w-px bg-stage-border"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 text-sm font-medium text-zinc-400 hover:border-stage-border hover:bg-stage-card hover:text-white disabled:opacity-50 transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </nav>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-stage-border bg-stage-card p-2 text-zinc-200 hover:text-white"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <nav
            className="border-t border-stage-border bg-stage px-4 pb-4 pt-3 md:hidden"
            aria-label="Mobile navigation"
          >
            <div className="mb-3 truncate rounded-md border border-stage-border bg-stage-card px-3 py-1.5 text-xs font-medium text-zinc-300">
              {club.name}
            </div>
            <div className="flex flex-col gap-1">
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const isActive =
                  pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-stage-card text-white border border-stage-border'
                        : 'text-zinc-300 hover:bg-stage-card/60 hover:text-white border border-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                onClick={handleSignOut}
                disabled={signingOut}
                className="mt-2 flex items-center gap-3 rounded-lg border border-stage-border bg-stage-card/50 px-3 py-2.5 text-left text-sm font-medium text-zinc-200 hover:bg-stage-card hover:text-white disabled:opacity-50 transition-colors"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
              </button>
            </div>
          </nav>
        )}
        {signOutError && (
          <div
            role="alert"
            className="border-t border-red-500/30 bg-red-950/80 px-4 py-2 text-center text-xs font-medium text-red-200"
          >
            {signOutError}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>
    </div>
  );
}

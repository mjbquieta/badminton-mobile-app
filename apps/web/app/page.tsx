import { clubsRepo } from '@matchly/db';
import {
  ArrowRight,
  Layers,
  MonitorPlay,
  SlidersHorizontal,
} from 'lucide-react';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CourtDiagram } from '@/components/CourtDiagram';
import { auth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const FEATURES = [
  {
    icon: SlidersHorizontal,
    accentClass: 'bg-badminton/15 text-badminton-dark',
    title: 'Skill-Band Queueing',
    description:
      'Match waiting players inside configurable 7-tier or simplified 4-tier ranges with built-in fairness rotation and latecomer offsets.',
  },
  {
    icon: Layers,
    accentClass: 'bg-pickleball/15 text-pickleball',
    title: 'Paddle Stacking',
    description:
      'Stack foursomes for fast open play, see 4/4 ready groups at a glance, and promote the next compatible stack straight to an open court.',
  },
  {
    icon: MonitorPlay,
    accentClass: 'bg-stage/10 text-ink',
    title: 'Live TV & Phone Display',
    description:
      'Share a zero-login 6-character code or QR link. Players track Now Playing and On Deck in real time from any wall screen or phone.',
  },
] as const;

export default async function HomePage() {
  let redirectTarget: '/sessions' | '/onboarding' | null = null;
  if (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING
  ) {
    try {
      const session = await auth.api.getSession({ headers: await headers() });
      if (session?.user?.id) {
        const club = await clubsRepo.getClubByOwner(session.user.id);
        redirectTarget = club ? '/sessions' : '/onboarding';
      }
    } catch {
      // Render the public landing page cleanly if the DB is unavailable.
    }
  }
  if (redirectTarget) {
    redirect(redirectTarget);
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Top Navbar on Dark Stage */}
      <header className="sticky top-0 z-40 border-b border-stage-border bg-stage/95 backdrop-blur text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-bold tracking-tight text-white"
          >
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-badminton" />
              <span className="h-2.5 w-2.5 rounded-full bg-pickleball" />
            </span>
            <span className="text-lg">Matchly</span>
          </Link>

          <nav
            className="hidden md:flex items-center gap-6 text-sm text-zinc-400"
            aria-label="Landing sections"
          >
            <a href="#courts" className="hover:text-white transition-colors">
              Courts
            </a>
            <a href="#modes" className="hover:text-white transition-colors">
              Queue Modes
            </a>
            <a href="#display" className="hover:text-white transition-colors">
              Live TV
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="rounded-lg border border-stage-border bg-stage-card px-3.5 py-2 text-sm font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-badminton px-3.5 py-2 text-sm font-semibold text-stage hover:bg-badminton-dark transition-colors"
            >
              Create Club
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Dark Charcoal Live Courts Stage Hero */}
        <section className="relative overflow-hidden bg-stage text-white border-b border-stage-border">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            aria-hidden="true"
            style={{
              backgroundImage:
                'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
              backgroundSize: '56px 56px',
            }}
          />

          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-stage-border bg-stage-card px-3.5 py-1.5 text-xs font-medium tracking-wide text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-badminton" />
                <span className="h-2 w-2 rounded-full bg-pickleball" />
                Badminton &amp; Pickleball Live Queueing
              </div>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.08]">
                Run every court like a live scoreboard.
              </h1>

              <p className="text-base sm:text-lg text-zinc-400 leading-relaxed max-w-xl">
                Keep badminton and pickleball nights moving with skill-band
                matching, paddle stacking, fairness rotation, and a live TV
                display players read from across the gym.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-badminton px-6 py-3 text-sm font-semibold text-stage hover:bg-badminton-dark transition-colors"
                >
                  <span>Create Club Account</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-lg border border-stage-border bg-stage-card px-6 py-3 text-sm font-semibold text-white hover:border-zinc-500 transition-colors"
                >
                  Sign In
                </Link>
              </div>

              <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-stage-border max-w-md">
                <div>
                  <dt className="text-xs text-zinc-500">Sports</dt>
                  <dd className="text-sm font-semibold text-white mt-0.5">
                    2 Native
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">Skill Scale</dt>
                  <dd className="text-sm font-semibold text-white mt-0.5">
                    7 or 4 Tiers
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-zinc-500">TV Display</dt>
                  <dd className="text-sm font-semibold text-white mt-0.5">
                    Zero Login
                  </dd>
                </div>
              </dl>
            </div>

            {/* Authentic Top-Down Court Stage Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-stage-border bg-stage-card p-5 shadow-stage space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stage-border">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-badminton" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                      Sample Live Board
                    </span>
                  </div>
                  <span className="rounded-md border border-stage-border bg-stage px-2.5 py-1 text-[11px] font-mono text-zinc-300">
                    TV · K7M4QX
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Badminton Court Card */}
                  <div className="rounded-xl border border-stage-border bg-stage p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-badminton" />
                        <span className="text-xs font-semibold text-white">
                          Court 1 · Badminton
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-badminton">
                        21-pt
                      </span>
                    </div>

                    <div className="relative">
                      <CourtDiagram
                        sportId="badminton"
                        className="w-full h-auto rounded-lg"
                      />
                      <span className="absolute top-2 left-2 rounded bg-stage/85 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100">
                        Maya / Ken
                      </span>
                      <span className="absolute bottom-2 right-2 rounded bg-stage/85 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100">
                        Liam / Sora
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Skill-Band · T4–T5</span>
                      <span className="font-mono text-zinc-200">11:42</span>
                    </div>
                  </div>

                  {/* Pickleball Court Card */}
                  <div className="rounded-xl border border-stage-border bg-stage p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-pickleball" />
                        <span className="text-xs font-semibold text-white">
                          Court 2 · Pickleball
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-pickleball-light">
                        11-pt
                      </span>
                    </div>

                    <div className="relative">
                      <CourtDiagram
                        sportId="pickleball"
                        className="w-full h-auto rounded-lg"
                      />
                      <span className="absolute top-2 left-2 rounded bg-stage/85 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100">
                        Noah / Ava
                      </span>
                      <span className="absolute bottom-2 right-2 rounded bg-stage/85 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-100">
                        Eli / Tess
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400">
                      <span>Paddle Stack · Open</span>
                      <span className="font-mono text-zinc-200">06:18</span>
                    </div>
                  </div>
                </div>

                {/* On-Deck Queue Strip */}
                <div className="rounded-xl border border-stage-border bg-stage p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold uppercase tracking-wider text-zinc-400">
                      On Deck Queue
                    </span>
                    <span className="text-zinc-400">Next up</span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-stage-border bg-stage-card px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-badminton shrink-0" />
                      <span className="font-semibold text-white truncate">
                        Skill-Band Match
                      </span>
                      <span className="text-zinc-400">T5–T6 · Doubles</span>
                    </div>
                    <span className="shrink-0 rounded bg-badminton/15 px-2 py-0.5 text-[11px] font-semibold text-badminton">
                      Ready
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-stage-border bg-stage-card px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-pickleball shrink-0" />
                      <span className="font-semibold text-white truncate">
                        Paddle Stack #1
                      </span>
                      <span className="text-zinc-400">4 paddles queued</span>
                    </div>
                    <span className="shrink-0 rounded bg-pickleball/20 px-2 py-0.5 text-[11px] font-semibold text-pickleball-light">
                      4/4 Ready
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Warm-Ivory Two Sports Band */}
        <section
          id="courts"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 space-y-10"
        >
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-ink-subtle">
              Multi-Sport Native
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-ink">
              Built for real court geometry
            </h2>
            <p className="text-base text-ink-muted leading-relaxed">
              Every session adapts its court colors, target scores, and default
              queueing flow to the sport you&apos;re running tonight.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-canvas-border bg-canvas-panel p-6 shadow-panel space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full bg-badminton" />
                  <h3 className="text-xl font-bold text-ink">Badminton</h3>
                </div>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-badminton-dark">
                  21-pt · Emerald
                </span>
              </div>
              <CourtDiagram sportId="badminton" className="w-full h-auto rounded-xl" />
              <p className="text-sm text-ink-muted leading-relaxed">
                Defaults to skill-band queueing with doubles tramlines,
                optional court pinning, and automatic fairness rotation across
                every game played.
              </p>
            </div>

            <div className="rounded-2xl border border-canvas-border bg-canvas-panel p-6 shadow-panel space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full bg-pickleball" />
                  <h3 className="text-xl font-bold text-ink">Pickleball</h3>
                </div>
                <span className="rounded-full bg-orange-50 border border-orange-200 px-3 py-1 text-xs font-semibold text-pickleball">
                  11-pt · Pro Blue &amp; Clay
                </span>
              </div>
              <CourtDiagram sportId="pickleball" className="w-full h-auto rounded-xl" />
              <p className="text-sm text-ink-muted leading-relaxed">
                Defaults to paddle stacking on unmistakable Pro Blue courts with
                clay Kitchen zones, or switch seamlessly to skill-band mode for
                rated open play.
              </p>
            </div>
          </div>
        </section>

        {/* Warm-Ivory Queue Modes Band */}
        <section
          id="modes"
          className="border-t border-canvas-border bg-canvas-panel"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-widest text-ink-subtle">
                QueueMaster Workflow
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-ink">
                Less clipboards. Faster rotations.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {FEATURES.map(({ icon: Icon, accentClass, title, description }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-canvas-border bg-canvas p-6 space-y-4"
                >
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${accentClass}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-bold text-ink">{title}</h3>
                  <p className="text-sm text-ink-muted leading-relaxed">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Split-Contrast CTA Band */}
        <section
          id="display"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="rounded-2xl border border-stage-border bg-stage p-8 sm:p-12 text-white shadow-stage flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="space-y-4 max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-stage-border bg-stage-card px-3 py-1 text-xs font-mono text-zinc-300">
                <span className="h-2 w-2 rounded-full bg-badminton" />
                CODE · K7M4QX · LIVE
              </div>
              <h2 className="text-3xl font-bold tracking-tight">
                Set up your club in under a minute.
              </h2>
              <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
                Pick your enabled sports, choose a 7-tier or 4-tier skill scale,
                set your court count, and launch your first live session right
                away.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                href="/register"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-badminton px-6 py-3 text-sm font-semibold text-stage hover:bg-badminton-dark transition-colors"
              >
                <span>Create Club Account</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center justify-center rounded-lg border border-stage-border bg-stage-card px-6 py-3 text-sm font-semibold text-white hover:border-zinc-500 transition-colors"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-canvas-border bg-canvas">
        <div className="mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 max-w-6xl px-4 py-8 sm:px-6 text-sm text-ink-muted">
          <div className="flex items-center gap-2.5 font-semibold text-ink">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2 w-2 rounded-full bg-badminton" />
              <span className="h-2 w-2 rounded-full bg-pickleball" />
            </span>
            <span>Matchly</span>
            <span className="font-normal text-ink-subtle">
              · Multi-sport live queueing
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-ink transition-colors">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-ink transition-colors">
              Create Club Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

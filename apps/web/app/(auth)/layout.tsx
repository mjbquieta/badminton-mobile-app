import { clubsRepo } from '@matchly/db';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CourtDiagram } from '@/components/CourtDiagram';
import { auth } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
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
      // Fall back to rendering the auth screen if the DB is unavailable.
    }
  }
  if (redirectTarget) {
    redirect(redirectTarget);
  }

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-[1.05fr_1fr] bg-canvas text-ink">
      {/* Left Dark Live Courts Stage panel (desktop) */}
      <aside className="hidden lg:flex flex-col justify-between border-r border-stage-border bg-stage p-12 text-white relative overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          aria-hidden="true"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />

        <div className="relative z-10">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-bold tracking-tight text-white hover:text-zinc-200 transition-colors"
          >
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-badminton" />
              <span className="h-2.5 w-2.5 rounded-full bg-pickleball" />
            </span>
            <span className="text-xl">Matchly</span>
          </Link>
        </div>

        <div className="relative z-10 space-y-8 my-auto py-12 max-w-md">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-stage-border bg-stage-card px-3 py-1 text-xs font-medium text-zinc-300">
              <span className="h-1.5 w-1.5 rounded-full bg-badminton" />
              <span className="h-1.5 w-1.5 rounded-full bg-pickleball" />
              Live Multi-Court Queueing
            </div>
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight leading-tight">
              Every court, balanced and in motion.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">
              Run badminton and pickleball sessions from one command console
              with skill-band queueing, paddle stacks, and live TV displays.
            </p>
          </div>

          <div className="rounded-2xl border border-stage-border bg-stage-card p-4 shadow-stage space-y-3">
            <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
              <span className="uppercase tracking-wider">Sample Stage</span>
              <span className="text-zinc-300">2 Courts Active</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <CourtDiagram sportId="badminton" className="w-full h-auto rounded-md" />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-200">Badminton · C1</span>
                  <span className="text-badminton font-semibold">21-pt</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <CourtDiagram sportId="pickleball" className="w-full h-auto rounded-md" />
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-zinc-200">Pickleball · C2</span>
                  <span className="text-pickleball-light font-semibold">11-pt</span>
                </div>
              </div>
            </div>
          </div>

          <ul className="space-y-2.5 text-sm text-zinc-300">
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-badminton shrink-0" />
              Fairness-aware skill-band & paddle stack rotation
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-pickleball shrink-0" />
              Zero-login TV display with 6-character share codes
            </li>
            <li className="flex items-center gap-2.5">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 shrink-0" />
              Dedicated club roster, match history, and leaderboards
            </li>
          </ul>
        </div>

        <p className="relative z-10 text-xs text-zinc-500">
          Matchly · Multi-sport live queueing
        </p>
      </aside>

      {/* Mobile compact header */}
      <header className="flex lg:hidden items-center justify-between border-b border-stage-border bg-stage px-5 py-4 text-white">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-bold tracking-tight text-white"
        >
          <span className="flex items-center gap-1" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-badminton" />
            <span className="h-2 w-2 rounded-full bg-pickleball" />
          </span>
          <span className="text-lg">Matchly</span>
        </Link>
        <span className="text-xs font-medium text-zinc-400">
          Club Console
        </span>
      </header>

      {/* Right light warm-ivory form workspace */}
      <main className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

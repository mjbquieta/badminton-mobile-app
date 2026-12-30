import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-stage text-white flex items-center justify-center px-6">
      <div className="max-w-xl w-full text-center space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-stage-border bg-stage-card px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-zinc-300">
          <span className="h-2 w-2 rounded-full bg-badminton" />
          <span className="h-2 w-2 rounded-full bg-pickleball" />
          Multi-Sport Live Queueing
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
          Matchly
        </h1>
        <p className="text-zinc-400 text-base sm:text-lg leading-relaxed">
          Run multi-court badminton and pickleball sessions with skill-band
          queueing, paddle stacks, and live court displays.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/register"
            className="w-full sm:w-auto rounded-lg bg-badminton px-6 py-3 text-sm font-semibold text-stage hover:bg-badminton-dark transition-colors"
          >
            Create Club Account
          </Link>
          <Link
            href="/login"
            className="w-full sm:w-auto rounded-lg border border-stage-border bg-stage-card px-6 py-3 text-sm font-semibold text-white hover:border-zinc-500 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </div>
    </main>
  );
}

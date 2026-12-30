import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8 bg-canvas text-ink">
      <div className="w-full max-w-md rounded-2xl border border-canvas-border bg-canvas-panel p-8 text-center shadow-panel">
        <h2 className="mb-2 text-3xl font-bold text-ink">404</h2>
        <p className="mb-6 text-sm text-ink-muted">Page not found</p>
        <Link
          href="/"
          className="inline-block rounded-lg bg-stage px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
        >
          Back to Matchly
        </Link>
      </div>
    </div>
  );
}

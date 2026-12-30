'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center p-8 bg-canvas text-ink">
      <div className="w-full max-w-md rounded-2xl border border-canvas-border bg-canvas-panel p-8 text-center shadow-panel">
        <h2 className="mb-2 text-xl font-bold text-ink">Something went wrong</h2>
        <p className="mb-6 text-sm text-ink-muted">
          {error.message || 'An unexpected error occurred.'}
        </p>
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-stage px-5 py-2.5 text-sm font-semibold text-white hover:bg-zinc-800 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}

import { sessionsRepo } from '@matchly/db';
import { NextResponse } from 'next/server';
import {
  normalizeShareCode,
  sanitizeLiveProjection,
  subscribeToShareCodeUpdates,
} from '@/lib/sse-hub';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const PING_INTERVAL_MS = 25_000;
const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
};
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};

const encoder = new TextEncoder();

function encodeSnapshotEvent(
  projection: ReturnType<typeof sanitizeLiveProjection>,
): Uint8Array {
  return encoder.encode(`event: snapshot\ndata: ${JSON.stringify(projection)}\n\n`);
}

/**
 * Public zero-login SSE endpoint streaming sanitized `LiveDisplayProjection`
 * updates multiplexed through the process-wide `sse-hub` Postgres listener.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ shareCode: string }> },
): Promise<Response> {
  const { shareCode } = await params;
  const normalized = normalizeShareCode(shareCode ?? '');
  if (!normalized) {
    return NextResponse.json(
      { error: 'Live session not found.' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  let initial;
  try {
    initial = await sessionsRepo.getPublicLiveProjection(normalized);
  } catch (error) {
    console.error('[api/live/[shareCode]/stream GET] failed initial load', error);
    return NextResponse.json(
      { error: 'Unable to load live session.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }

  if (!initial) {
    return NextResponse.json(
      { error: 'Live session not found.' },
      { status: 404, headers: NO_STORE_HEADERS },
    );
  }

  const sanitizedInitial = sanitizeLiveProjection(initial);

  // Completed sessions do not need a persistent LISTEN subscription.
  if (sanitizedInitial.status === 'completed') {
    const completedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encodeSnapshotEvent(sanitizedInitial));
        controller.close();
      },
    });
    return new Response(completedStream, { status: 200, headers: SSE_HEADERS });
  }

  let isClosed = false;
  let inFlight = false;
  let pendingRefresh = false;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => Promise<void>) | null = null;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;

  const cleanup = (): void => {
    if (isClosed) {
      return;
    }
    isClosed = true;
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    request.signal.removeEventListener('abort', onAbort);
    const activeUnsub = unsubscribe;
    unsubscribe = null;
    if (activeUnsub) {
      void activeUnsub().catch((error) => {
        console.error('[api/live/[shareCode]/stream GET] unsubscribe error', error);
      });
    }
  };

  const closeStream = (): void => {
    cleanup();
    if (streamController) {
      try {
        streamController.close();
      } catch {
        // Stream may already be closed or errored by the runtime.
      }
      streamController = null;
    }
  };

  const safeEnqueue = (chunk: Uint8Array): boolean => {
    if (isClosed || !streamController) {
      return false;
    }
    try {
      streamController.enqueue(chunk);
      return true;
    } catch {
      cleanup();
      return false;
    }
  };

  const onAbort = (): void => {
    closeStream();
  };

  const pushFreshSnapshot = async (): Promise<void> => {
    if (isClosed) {
      return;
    }
    if (inFlight) {
      pendingRefresh = true;
      return;
    }

    inFlight = true;
    try {
      do {
        pendingRefresh = false;
        const fresh = await sessionsRepo.getPublicLiveProjection(normalized);
        if (isClosed) {
          return;
        }
        if (!fresh) {
          closeStream();
          return;
        }
        const sanitized = sanitizeLiveProjection(fresh);
        if (!safeEnqueue(encodeSnapshotEvent(sanitized))) {
          return;
        }
        if (sanitized.status === 'completed') {
          closeStream();
          return;
        }
      } while (pendingRefresh && !isClosed);
    } catch (error) {
      console.error('[api/live/[shareCode]/stream GET] snapshot refresh error', error);
    } finally {
      inFlight = false;
    }
  };

  try {
    unsubscribe = await subscribeToShareCodeUpdates(normalized, () => {
      void pushFreshSnapshot();
    });
  } catch (error) {
    console.error('[api/live/[shareCode]/stream GET] subscribe failed', error);
    return NextResponse.json(
      { error: 'Live stream temporarily unavailable.' },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  if (request.signal.aborted) {
    cleanup();
    return new Response(null, { status: 204, headers: SSE_HEADERS });
  }

  request.signal.addEventListener('abort', onAbort, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;
      if (!safeEnqueue(encodeSnapshotEvent(sanitizedInitial))) {
        closeStream();
        return;
      }

      pingTimer = setInterval(() => {
        safeEnqueue(encoder.encode(': ping\n\n'));
      }, PING_INTERVAL_MS);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, { status: 200, headers: SSE_HEADERS });
}

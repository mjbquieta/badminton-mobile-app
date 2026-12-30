import { type SQL, sql } from 'drizzle-orm';
import { getSqlClient } from '../client';

/** Minimal Drizzle database or transaction executor capable of running parameterized SQL. */
export type SqlExecutor = {
  execute: (query: SQL) => Promise<unknown>;
};

/** PostgreSQL LISTEN/NOTIFY channel broadcast after session mutations commit. */
export const SESSION_UPDATE_CHANNEL = 'session_update';

/**
 * Emit a transactional PostgreSQL `NOTIFY session_update, <shareCode>` event.
 * When executed inside a `db.transaction`, PostgreSQL delivers the notification only on commit.
 */
export async function notifySessionUpdate(
  executor: SqlExecutor,
  shareCode: string,
): Promise<void> {
  await executor.execute(
    sql`SELECT pg_notify(${SESSION_UPDATE_CHANNEL}, ${shareCode})`,
  );
}

/**
 * Subscribe to `session_update` PostgreSQL notifications for a specific `shareCode`.
 * Returns an idempotent async unsubscribe function.
 */
export async function subscribeToSessionUpdates(
  shareCode: string,
  onEvent: () => void,
): Promise<() => Promise<void>> {
  const client = getSqlClient();
  const listener = await client.listen(SESSION_UPDATE_CHANNEL, (payload) => {
    if (payload === shareCode) {
      onEvent();
    }
  });

  let closed = false;
  return async () => {
    if (closed) {
      return;
    }
    closed = true;
    await listener.unlisten();
  };
}

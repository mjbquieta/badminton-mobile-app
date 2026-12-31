import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import * as schema from './schema';

export type MatchlyDatabase = PostgresJsDatabase<typeof schema>;

type GlobalDbCache = {
  __matchlySql?: Sql;
  __matchlyDb?: MatchlyDatabase;
};

const globalCache = globalThis as typeof globalThis & GlobalDbCache;

/** Returns a lazily initialized pooled `postgres` client (also used for `LISTEN/NOTIFY`). */
export function getSqlClient(): Sql {
  if (!globalCache.__matchlySql) {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
      throw new Error('DATABASE_URL environment variable is not set');
    }
    globalCache.__matchlySql = postgres(databaseUrl, {
      max: 10,
      idle_timeout: 20,
      connect_timeout: 10,
    });
  }
  return globalCache.__matchlySql;
}

/** Returns the lazily initialized Drizzle database instance bound to the Matchly schema. */
export function getDb(): MatchlyDatabase {
  if (!globalCache.__matchlyDb) {
    globalCache.__matchlyDb = drizzle(getSqlClient(), { schema });
  }
  return globalCache.__matchlyDb;
}

/**
 * Lazy Drizzle `PostgresJsDatabase` proxy. Safe to import during builds/tests when
 * `DATABASE_URL` is unset; connects only on first property access.
 */
export const db: MatchlyDatabase = new Proxy({} as MatchlyDatabase, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

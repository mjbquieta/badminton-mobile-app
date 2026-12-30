import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
  db,
} from '@matchly/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';

/**
 * Better Auth server instance backed by Matchly's Drizzle Postgres adapter.
 * Safe to import at build time when `DATABASE_URL` is unset because `@matchly/db`
 * initializes its Postgres connection lazily on first query.
 */
export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: authUsers,
      session: authSessions,
      account: authAccounts,
      verification: authVerifications,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  plugins: [nextCookies()],
});

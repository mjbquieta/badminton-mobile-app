import { afterEach, describe, expect, it, vi } from 'vitest';

const ORIGINAL_SECRET = process.env.BETTER_AUTH_SECRET;
const ORIGINAL_URL = process.env.BETTER_AUTH_URL;
const ORIGINAL_DATABASE_URL = process.env.DATABASE_URL;

describe('Better Auth runtime schema contract', () => {
  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) {
      delete process.env.BETTER_AUTH_SECRET;
    } else {
      process.env.BETTER_AUTH_SECRET = ORIGINAL_SECRET;
    }
    if (ORIGINAL_URL === undefined) {
      delete process.env.BETTER_AUTH_URL;
    } else {
      process.env.BETTER_AUTH_URL = ORIGINAL_URL;
    }
    if (ORIGINAL_DATABASE_URL === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = ORIGINAL_DATABASE_URL;
    }
    vi.resetModules();
  });

  it('passes Drizzle schema validation on /api/auth/get-session without SCHEMA_MISMATCH', async () => {
    process.env.BETTER_AUTH_SECRET = 'test-secret-for-schema-validation-only-123456';
    process.env.BETTER_AUTH_URL = 'http://localhost:3000';
    delete process.env.DATABASE_URL;

    vi.resetModules();
    const { auth } = await import('@/lib/auth');

    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/get-session'),
    );
    const bodyText = await response.text();

    expect(bodyText).not.toMatch(/SCHEMA_MISMATCH|SchemaMismatchError|Missing tables/i);
    expect([200, 500]).toContain(response.status);
  });
});

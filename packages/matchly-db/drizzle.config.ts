import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://matchly:matchly_dev_password@127.0.0.1:5432/matchly',
  },
  strict: true,
  verbose: true,
});

import { defineConfig } from 'drizzle-kit';

// DATABASE_URL_UNPOOLED is what Neon's Vercel integration names the direct
// connection; migrations should use it. Falls back to DATABASE_URL locally.
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./db/auth-schema.ts', './db/schema.ts'],
  out: './db/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '',
  },
  strict: true,
  verbose: true,
});

// GET /api/health — confirms the platform accounts are wired up. Use it right after
// creating Neon / Upstash and setting env vars in Vercel. Reports status words only,
// never connection strings or error text, so it's safe to leave public.
import { sql } from 'drizzle-orm';
import { db } from '@/lib/core/db';
import { redis } from '@/lib/core/redis';
import { encrypt, decrypt, sign, verify } from '@/lib/core/crypto';

export const dynamic = 'force-dynamic';

type Status = 'ok' | 'missing' | 'error';

/** `required` entries are env var names; "A|B" means either one will do. */
async function check(required: string[], fn: () => Promise<unknown> | unknown): Promise<Status> {
  if (required.some(names => names.split('|').every(n => !process.env[n]))) return 'missing';
  try { await fn(); return 'ok'; } catch { return 'error'; }
}

export async function GET() {
  const checks = {
    database: await check(['DATABASE_URL'], () => db().execute(sql`select 1`)),
    migrations: await check(['DATABASE_URL'], () => db().execute(sql`select 1 from tenants limit 1`)),
    redis: await check(['KV_REST_API_URL|UPSTASH_REDIS_REST_URL', 'KV_REST_API_TOKEN|UPSTASH_REDIS_REST_TOKEN'], () => redis().ping()),
    encryption: await check(['ENCRYPTION_KEYS', 'ENCRYPTION_KEY_ID'], () => {
      if (decrypt(encrypt('ping', 'health'), 'health') !== 'ping') throw new Error();
    }),
    signing: await check(['TOKEN_SIGNING_SECRET'], () => {
      if (verify(sign('ping')) !== 'ping') throw new Error();
    }),
    cronSecret: process.env.CRON_SECRET ? 'ok' : 'missing',
    authSecret: (process.env.BETTER_AUTH_SECRET?.length ?? 0) >= 32 ? 'ok' : 'missing',
    appUrl: process.env.APP_URL ? 'ok' : 'missing',
  } satisfies Record<string, Status>;

  // Not needed for the app to run, but needed before real customers sign up.
  const beforeLaunch = {
    email: process.env.RESEND_API_KEY ? 'ok' : 'missing',
    googleSignIn: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? 'ok' : 'missing',
    hubspot: process.env.HUBSPOT_CLIENT_ID && process.env.HUBSPOT_CLIENT_SECRET ? 'ok' : 'missing',
  } satisfies Record<string, Status>;

  const ok = Object.values(checks).every(s => s === 'ok');
  return Response.json({ ok, checks, beforeLaunch }, { status: ok ? 200 : 503 });
}

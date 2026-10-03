// lib/core/redis.ts — one Upstash client, replacing the ~6 copy-pasted redis() helpers.
// Accepts either the Vercel Marketplace names (KV_REST_API_*) or Upstash's own.
import { Redis } from '@upstash/redis';
import { randomBytes } from 'node:crypto';

let client: Redis | null = null;

export function redis(): Redis {
  if (client) return client;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Redis is not configured (KV_REST_API_URL / KV_REST_API_TOKEN)');
  client = new Redis({ url, token });
  return client;
}

/**
 * Take a lock for `ttlSeconds`. Returns a release function, or null if someone else holds it.
 * Used so a tenant run that overruns its 5-minute tick can't overlap the next one.
 */
export async function acquireLock(key: string, ttlSeconds: number): Promise<(() => Promise<void>) | null> {
  const owner = randomBytes(12).toString('base64url');
  const ok = await redis().set(key, owner, { nx: true, ex: ttlSeconds });
  if (ok !== 'OK') return null;
  // Delete only if we still own it, so an expired-then-retaken lock isn't released by us.
  return async () => {
    await redis().eval(
      "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end",
      [key], [owner],
    );
  };
}

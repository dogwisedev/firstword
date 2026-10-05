// lib/backstage/guard.ts — who may see Backstage. Anyone else gets an ordinary "not found":
// nothing reveals that the page exists, and there's no login form here to attack.
//   1. the secret key in the address matches BACKSTAGE_KEY
//   2. they're logged in (normally, not while "logged in as" a customer)
//   3. their verified email is in PLATFORM_ADMINS
//   4. they logged in within the last 12 hours
import { timingSafeEqual } from 'node:crypto';
import { notFound } from 'next/navigation';
import { and, eq, isNotNull, notInArray, sql } from 'drizzle-orm';
import { getSession } from '../auth/session';
import { db } from '../core/db';
import { user } from '../../db/auth-schema';

const MAX_SESSION_AGE_MS = 12 * 60 * 60 * 1000;
export const admins = () => (process.env.PLATFORM_ADMINS ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

function keyMatches(given: string): boolean {
  const expected = process.env.BACKSTAGE_KEY ?? '';
  if (expected.length < 20) return false;   // never open with a missing or weak key
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type Admin = { id: string; email: string; name: string };

/** For pages and the actions route. Returns the admin, 'stale' (log in again), or 404s. */
export async function backstage(key: string): Promise<Admin | 'stale'> {
  if (!keyMatches(key)) notFound();
  const s = await getSession();
  if (!s || s.session.impersonatedBy || !s.user.emailVerified) notFound();
  const list = admins();
  if (!list.includes(s.user.email.toLowerCase())) notFound();

  // Keep Better Auth's admin role exactly in step with PLATFORM_ADMINS.
  await db().update(user).set({ role: 'admin' }).where(and(eq(user.id, s.user.id), sql`${user.role} is distinct from 'admin'`));
  if (list.length) await db().update(user).set({ role: null }).where(and(eq(user.role, 'admin'), isNotNull(user.email), notInArray(sql`lower(${user.email})`, list)));

  if (Date.now() - new Date(s.session.createdAt).getTime() > MAX_SESSION_AGE_MS) return 'stale';
  return { id: s.user.id, email: s.user.email, name: s.user.name };
}

/**
 * The Backstage address, for admins only (shown as a shield in the sidebar), so nobody
 * has to type or paste the key. Everyone else gets null and sees nothing.
 */
export function backstageHrefFor(u: { email: string; emailVerified: boolean }): string | null {
  const key = process.env.BACKSTAGE_KEY ?? '';
  if (key.length < 20 || !u.emailVerified || !admins().includes(u.email.toLowerCase())) return null;
  return `/backstage/${key}`;
}

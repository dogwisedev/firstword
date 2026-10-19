// lib/integrations/quo/connection.ts — connecting a workspace's Quo account with an API key.
// The key and Quo's webhook signing key are stored encrypted. Firstword creates its own
// webhook so replies and STOP come back automatically; nothing for the customer to set up.
import { randomBytes } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { encrypt, decrypt } from '../../core/crypto';
import { createMessageWebhook, deleteWebhook, listNumbers, QuoApiError, type QuoNumber } from './api';

const C = schema.connections, S = schema.senders;
const ctxOf = (c: { tenantId: string; id: string }) => `${c.tenantId}:${c.id}`;
export type QuoMeta = { webhookId?: string; webhookKeyEnc?: string; webhookToken: string; keyLast4: string; numbers: QuoNumber[]; connectedAt: string };

export class QuoConnectError extends Error { constructor(public reason: 'bad_key' | 'no_access' | 'no_numbers' | 'failed', message: string) { super(message); } }

export async function getQuo(tenantId: string) {
  const c = (await db().select().from(C).where(and(eq(C.tenantId, tenantId), eq(C.provider, 'quo'))).limit(1))[0];
  if (!c) return null;
  return { ...c, meta: c.meta as unknown as QuoMeta, apiKey: () => decrypt(c.accessTokenEnc!, ctxOf(c)) };
}

export async function connectQuo(tenantId: string, apiKey: string, appUrl: string) {
  const key = apiKey.trim();
  let numbers: QuoNumber[];
  try { numbers = await listNumbers(key); }
  catch (err) {
    if (err instanceof QuoApiError && err.status === 401) throw new QuoConnectError('bad_key', 'Quo didn’t accept that API key. Copy it again from Quo (Settings → API) and paste the whole key.');
    if (err instanceof QuoApiError && err.status === 403) throw new QuoConnectError('no_access', 'That key can’t see your numbers. Generate the key as a Quo owner or admin.');
    throw new QuoConnectError('failed', 'Quo didn’t respond. Try again in a moment.');
  }
  if (!numbers.length) throw new QuoConnectError('no_numbers', 'That Quo workspace has no phone numbers yet. Add a number in Quo, then connect.');

  // Replacing an earlier key: remove the old webhook first (best effort).
  const old = await getQuo(tenantId);
  if (old?.meta.webhookId) { try { await deleteWebhook(old.apiKey(), old.meta.webhookId); } catch { /* old key may be revoked */ } }

  const id = old?.id ?? crypto.randomUUID();
  const webhookToken = old?.meta.webhookToken ?? randomBytes(24).toString('base64url');
  let hook: { id: string; key: string; orgId: string } | null = null;
  try { hook = await createMessageWebhook(key, `${appUrl.replace(/\/+$/, '')}/api/webhooks/quo/${webhookToken}`); }
  catch (err) { console.error('[quo] webhook not created', (err as Error).message); }

  const meta: QuoMeta = { webhookId: hook?.id, webhookKeyEnc: hook?.key ? encrypt(hook.key, `${tenantId}:${id}:webhook`) : undefined,
    webhookToken, keyLast4: key.slice(-4), numbers, connectedAt: new Date().toISOString() };
  const values = { tenantId, provider: 'quo' as const, externalAccountId: hook?.orgId ?? 'quo', accessTokenEnc: encrypt(key, `${tenantId}:${id}`),
    status: 'active' as const, lastError: null, lastErrorAt: null, meta: meta as unknown as Record<string, unknown> };
  if (old) await db().update(C).set(values).where(eq(C.id, id));
  else await db().insert(C).values({ id, ...values });
  const linked = await autoLink(tenantId, numbers);
  return { numbers: numbers.length, linked, webhook: Boolean(hook) };
}

/** Each sender without a number gets the first Quo number whose users include their email. */
export async function autoLink(tenantId: string, numbers: QuoNumber[]): Promise<number> {
  const senders = await db().select().from(S).where(and(eq(S.tenantId, tenantId), isNull(S.quoNumberId)));
  let n = 0;
  for (const s of senders) {
    const hit = numbers.find(num => num.users.some(u => u.email.toLowerCase() === s.email.toLowerCase()));
    if (hit) { await db().update(S).set({ quoNumberId: hit.id }).where(eq(S.id, s.id)); n++; }
  }
  return n;
}

export async function refreshNumbers(tenantId: string) {
  const q = await getQuo(tenantId);
  if (!q) return null;
  const numbers = await listNumbers(q.apiKey());
  await db().update(C).set({ meta: sql`${C.meta} || ${JSON.stringify({ numbers })}::jsonb` }).where(eq(C.id, q.id));
  await autoLink(tenantId, numbers);
  return numbers;
}

export async function disconnectQuo(tenantId: string): Promise<boolean> {
  const q = await getQuo(tenantId);
  if (!q) return false;
  if (q.meta.webhookId) { try { await deleteWebhook(q.apiKey(), q.meta.webhookId); } catch { /* best effort */ } }
  await db().update(S).set({ quoNumberId: null }).where(eq(S.tenantId, tenantId));
  await db().delete(C).where(eq(C.id, q.id));
  return true;
}

export async function markQuoBroken(tenantId: string, message: string) {
  await db().update(C).set({ status: 'needs_reauth', lastError: message, lastErrorAt: new Date() }).where(and(eq(C.tenantId, tenantId), eq(C.provider, 'quo')));
}

export function webhookKeyOf(c: { tenantId: string; id: string; meta: QuoMeta }): string | null {
  return c.meta.webhookKeyEnc ? decrypt(c.meta.webhookKeyEnc, `${c.tenantId}:${c.id}:webhook`) : null;
}

/** The Quo user to send as: the sender's own Quo account, if they're on that number. */
export function quoUserFor(numbers: QuoNumber[], numberId: string, email: string): string | undefined {
  return numbers.find(n => n.id === numberId)?.users.find(u => u.email.toLowerCase() === email.toLowerCase())?.id;
}

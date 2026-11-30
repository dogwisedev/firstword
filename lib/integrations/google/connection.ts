// lib/integrations/google/connection.ts — each sender's own Gmail: connect, keep the token
// fresh, send through it, disconnect. One row per mailbox in `connections` (provider 'google').
import { and, eq, sql, inArray } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { decrypt, encrypt } from '../../core/crypto';
import { acquireLock } from '../../core/redis';
import { tenantKey } from '../../core/keys';
import { exchangeGoogleCode, googleEmail, GoogleAuthError, refreshGoogleTokens, revokeGoogleToken } from './oauth';
import { GMAIL_SEND, gmailBase } from './config';
import { buildMime, type Mail } from './mime';
import { sendEmail as sendProductEmail } from '../../email/send';

export type GmailConnection = typeof schema.connections.$inferSelect;
export class GmailConnectError extends Error { constructor(public code: 'missing_scope' | 'unverified_email') { super(code); } }
export class GmailNotConnectedError extends Error { constructor(public reason: 'not_connected' | 'needs_reauth') { super(`Gmail ${reason}`); } }
export class GmailSendError extends Error { constructor(public status: number, public body: string) { super(`Gmail send failed (${status}): ${body.slice(0, 200)}`); } }

const ctxOf = (c: { tenantId: string; id: string }) => `${c.tenantId}:${c.id}`;
const REFRESH_EARLY_MS = 2 * 60 * 1000;
const C = schema.connections;

export async function getGmailConnection(tenantId: string, connectionId: string) {
  return (await db().select().from(C).where(and(eq(C.tenantId, tenantId), eq(C.id, connectionId), eq(C.provider, 'google'))).limit(1))[0] ?? null;
}
/** Every sending mailbox (Gmail and SMTP); the name stays for the pages that use it. */
export async function listGmailConnections(tenantId: string) {
  return db().select().from(C).where(and(eq(C.tenantId, tenantId), inArray(C.provider, ['google', 'smtp'])));
}

/** Completes the Google consent screen: stores the mailbox and links it to the matching sender. */
export async function connectGmail(input: { tenantId: string; userId: string; code: string }) {
  const tokens = await exchangeGoogleCode(input.code);
  // People can untick the Gmail box on Google's screen; without it we can't send.
  if (!tokens.scopes.includes(GMAIL_SEND)) throw new GmailConnectError('missing_scope');
  const { email, verified } = await googleEmail(tokens.accessToken);
  if (!verified) throw new GmailConnectError('unverified_email');

  const existing = (await db().select().from(C).where(and(eq(C.tenantId, input.tenantId), eq(C.provider, 'google'), eq(C.externalAccountId, email))).limit(1))[0];
  const id = existing?.id ?? crypto.randomUUID();
  const ctx = ctxOf({ tenantId: input.tenantId, id });
  const values = {
    userId: input.userId, scopes: tokens.scopes,
    accessTokenEnc: encrypt(tokens.accessToken, ctx), refreshTokenEnc: encrypt(tokens.refreshToken, ctx),
    expiresAt: tokens.expiresAt, status: 'active' as const, lastError: null, lastErrorAt: null,
    meta: { email, connectedAt: new Date().toISOString() },
  };
  await db().insert(C).values({ id, tenantId: input.tenantId, provider: 'google', externalAccountId: email, ...values })
    .onConflictDoUpdate({ target: [C.tenantId, C.provider, C.externalAccountId], set: values });

  // Link it to the HubSpot user with the same email, if there is one.
  const linked = await db().update(schema.senders).set({ mailboxConnectionId: id })
    .where(and(eq(schema.senders.tenantId, input.tenantId), sql`lower(${schema.senders.email}) = ${email}`))
    .returning({ id: schema.senders.id });
  return { id, email, linkedSender: linked.length > 0 };
}

/** A valid access token, refreshed under a lock when it's about to expire. */
export async function gmailAccessToken(tenantId: string, connectionId: string, opts: { force?: boolean } = {}): Promise<string> {
  let c = await getGmailConnection(tenantId, connectionId);
  if (!c) throw new GmailNotConnectedError('not_connected');
  if (c.status !== 'active') throw new GmailNotConnectedError('needs_reauth');
  const fresh = (x: GmailConnection) => x.accessTokenEnc && x.expiresAt && x.expiresAt.getTime() - Date.now() > REFRESH_EARLY_MS;
  if (!opts.force && fresh(c)) return decrypt(c.accessTokenEnc!, ctxOf(c));

  const release = await acquireLock(tenantKey(tenantId, 'google', 'refresh', connectionId), 30);
  if (!release) {
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 500));
      c = await getGmailConnection(tenantId, connectionId);
      if (c?.status === 'active' && fresh(c)) return decrypt(c.accessTokenEnc!, ctxOf(c));
    }
    throw new Error('Timed out waiting for the Gmail token refresh');
  }
  try {
    c = await getGmailConnection(tenantId, connectionId);
    if (!c) throw new GmailNotConnectedError('not_connected');
    if (!opts.force && fresh(c)) return decrypt(c.accessTokenEnc!, ctxOf(c));
    const t = await refreshGoogleTokens(decrypt(c.refreshTokenEnc!, ctxOf(c)));
    await db().update(C).set({
      accessTokenEnc: encrypt(t.accessToken, ctxOf(c)), refreshTokenEnc: encrypt(t.refreshToken, ctxOf(c)),
      expiresAt: t.expiresAt, lastError: null, lastErrorAt: null,
    }).where(eq(C.id, c.id));
    return t.accessToken;
  } catch (err) {
    if (err instanceof GoogleAuthError && err.revoked && c) {
      await markNeedsReauth(c, err.message);
      throw new GmailNotConnectedError('needs_reauth');
    }
    throw err;
  } finally { await release(); }
}

/** Pauses the mailbox and tells its owner once (not on every failed send). */
async function markNeedsReauth(c: GmailConnection, reason: string) {
  const was = c.status;
  await db().update(C).set({ status: 'needs_reauth', lastError: reason, lastErrorAt: new Date() }).where(eq(C.id, c.id));
  if (was !== 'active' || !c.userId) return;
  const u = (await db().select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, c.userId)).limit(1))[0];
  if (!u) return;
  const url = `${process.env.APP_URL?.replace(/\/+$/, '')}/app/team`;
  sendProductEmail({
    to: u.email, subject: 'Reconnect your Gmail to keep sequences sending',
    text: `Google stopped letting Firstword send from ${c.externalAccountId}, so emails from it are paused.\n\nReconnect it here: ${url}`,
    html: `<p>Google stopped letting Firstword send from <strong>${c.externalAccountId}</strong>, so emails from it are paused.</p><p><a href="${url}">Reconnect Gmail</a></p>`,
  });
}

/** Sends one email from the connected mailbox. Retries once with a fresh token on 401. */
export async function sendViaGmail(tenantId: string, connectionId: string, mail: Omit<Mail, 'from'> & { fromName?: string | null }) {
  const c = await getGmailConnection(tenantId, connectionId);
  if (!c) throw new GmailNotConnectedError('not_connected');
  const { formatAddress } = await import('./mime');
  const raw = Buffer.from(buildMime({ ...mail, from: formatAddress(c.externalAccountId, mail.fromName) }), 'utf8').toString('base64url');
  const call = (token: string) => fetch(`${gmailBase()}/gmail/v1/users/me/messages/send`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw }),
  });
  let res = await call(await gmailAccessToken(tenantId, connectionId));
  if (res.status === 401) res = await call(await gmailAccessToken(tenantId, connectionId, { force: true }));
  if (!res.ok) throw new GmailSendError(res.status, await res.text());
  return (await res.json()) as { id: string; threadId: string };
}

export async function disconnectGmail(tenantId: string, connectionId: string): Promise<boolean> {
  const c = await getGmailConnection(tenantId, connectionId);
  if (!c) return false;
  // Senders using it fall back to "not connected"; the FK sets their link to null.
  await db().delete(C).where(eq(C.id, c.id));
  if (c.refreshTokenEnc) { try { await revokeGoogleToken(decrypt(c.refreshTokenEnc, ctxOf(c))); } catch { /* best effort */ } }
  return true;
}

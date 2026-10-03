// lib/integrations/hubspot/connection.ts — a workspace's HubSpot connection: connect,
// hand out a valid access token (refreshing when needed), disconnect.
//
// One HubSpot portal per workspace, and one workspace per portal. The database enforces
// the second (tenants.hubspot_portal_id is unique); connectHubSpot enforces the first.
import { and, eq, ne } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { decrypt, encrypt } from '../../core/crypto';
import { acquireLock } from '../../core/redis';
import { tenantKey } from '../../core/keys';
import { exchangeCode, refreshTokens, revokeRefreshToken, tokenInfo, HubSpotAuthError } from './oauth';
import { HUBSPOT_SCOPES } from './config';
import { isUniqueViolation } from '../../core/errors';

export type HubSpotConnection = typeof schema.connections.$inferSelect;

export class HubSpotConnectError extends Error {
  constructor(public code: 'portal_taken' | 'other_portal' | 'missing_scopes') { super(code); }
}
export class HubSpotNotConnectedError extends Error {
  constructor(public reason: 'not_connected' | 'needs_reauth') { super(`HubSpot ${reason}`); }
}

const where = (tenantId: string) => and(eq(schema.connections.tenantId, tenantId), eq(schema.connections.provider, 'hubspot'));
const tokenContext = (tenantId: string, connectionId: string) => `${tenantId}:${connectionId}`;
const REFRESH_EARLY_MS = 2 * 60 * 1000;

export async function getHubSpotConnection(tenantId: string): Promise<HubSpotConnection | null> {
  return (await db().select().from(schema.connections).where(where(tenantId)).limit(1))[0] ?? null;
}

/** Completes the install: swaps the code for tokens and links the portal to the workspace. */
export async function connectHubSpot(input: { tenantId: string; userId: string; code: string }) {
  const { tenantId, userId, code } = input;
  const tokens = await exchangeCode(code);
  const info = await tokenInfo(tokens.accessToken);

  const missing = HUBSPOT_SCOPES.filter(s => !info.scopes.includes(s));
  if (missing.length) throw new HubSpotConnectError('missing_scopes');

  const tenant = (await db().select().from(schema.tenants).where(eq(schema.tenants.id, tenantId)).limit(1))[0];
  if (!tenant) throw new Error(`Tenant ${tenantId} not found`);
  if (tenant.hubspotPortalId && tenant.hubspotPortalId !== info.hubId) throw new HubSpotConnectError('other_portal');

  const taken = await db().select({ id: schema.tenants.id }).from(schema.tenants)
    .where(and(eq(schema.tenants.hubspotPortalId, info.hubId), ne(schema.tenants.id, tenantId))).limit(1);
  if (taken.length) throw new HubSpotConnectError('portal_taken');

  // Reuse the row id on reconnect: the tokens are encrypted against it.
  const existing = await getHubSpotConnection(tenantId);
  const id = existing?.id ?? crypto.randomUUID();
  const ctx = tokenContext(tenantId, id);
  const meta = { hubDomain: info.hubDomain, installedBy: info.user, connectedByUserId: userId };
  const values = {
    scopes: info.scopes,
    accessTokenEnc: encrypt(tokens.accessToken, ctx),
    refreshTokenEnc: encrypt(tokens.refreshToken, ctx),
    expiresAt: tokens.expiresAt,
    status: 'active' as const,
    lastError: null,
    lastErrorAt: null,
    meta,
  };

  try {
    await db().batch([
      db().update(schema.tenants).set({ hubspotPortalId: info.hubId }).where(eq(schema.tenants.id, tenantId)),
      db().insert(schema.connections)
        .values({ id, tenantId, provider: 'hubspot', externalAccountId: info.hubId, ...values })
        .onConflictDoUpdate({ target: [schema.connections.tenantId, schema.connections.provider, schema.connections.externalAccountId], set: values }),
    ]);
  } catch (err) {
    // Another workspace claimed the same portal between our check and this write.
    if (isUniqueViolation(err, 'tenants_hubspot_portal_uq')) throw new HubSpotConnectError('portal_taken');
    throw err;
  }
  return { hubId: info.hubId, hubDomain: info.hubDomain };
}

/**
 * A valid access token for the workspace's portal. Refreshes it when it's about to expire,
 * holding a lock so parallel runs for the same workspace don't all refresh at once.
 */
export async function hubspotAccessToken(tenantId: string, opts: { force?: boolean } = {}): Promise<string> {
  let conn = await getHubSpotConnection(tenantId);
  if (!conn) throw new HubSpotNotConnectedError('not_connected');
  if (conn.status !== 'active') throw new HubSpotNotConnectedError('needs_reauth');

  const fresh = (c: HubSpotConnection) => c.accessTokenEnc && c.expiresAt && c.expiresAt.getTime() - Date.now() > REFRESH_EARLY_MS;
  if (!opts.force && fresh(conn)) return decrypt(conn.accessTokenEnc!, tokenContext(tenantId, conn.id));

  const release = await acquireLock(tenantKey(tenantId, 'hubspot', 'refresh'), 30);
  if (!release) {
    // Another run is refreshing right now. Wait for it to finish, then use its token.
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 500));
      conn = await getHubSpotConnection(tenantId);
      if (conn && conn.status === 'active' && fresh(conn)) return decrypt(conn.accessTokenEnc!, tokenContext(tenantId, conn.id));
    }
    throw new Error('Timed out waiting for the HubSpot token refresh');
  }

  try {
    conn = await getHubSpotConnection(tenantId);
    if (!conn) throw new HubSpotNotConnectedError('not_connected');
    if (!opts.force && fresh(conn)) return decrypt(conn.accessTokenEnc!, tokenContext(tenantId, conn.id));
    const ctx = tokenContext(tenantId, conn.id);
    const tokens = await refreshTokens(decrypt(conn.refreshTokenEnc!, ctx));
    await db().update(schema.connections).set({
      accessTokenEnc: encrypt(tokens.accessToken, ctx),
      refreshTokenEnc: encrypt(tokens.refreshToken, ctx),
      expiresAt: tokens.expiresAt,
      lastError: null,
      lastErrorAt: null,
    }).where(eq(schema.connections.id, conn.id));
    return tokens.accessToken;
  } catch (err) {
    if (err instanceof HubSpotAuthError && err.revoked && conn) {
      await db().update(schema.connections).set({ status: 'needs_reauth', lastError: err.message, lastErrorAt: new Date() })
        .where(eq(schema.connections.id, conn.id));
      throw new HubSpotNotConnectedError('needs_reauth');
    }
    throw err;
  } finally {
    await release();
  }
}

/** Removes the connection and unlinks the portal. Senders stay, so reconnecting the same portal keeps them. */
export async function disconnectHubSpot(tenantId: string): Promise<void> {
  const conn = await getHubSpotConnection(tenantId);
  await db().batch([
    db().delete(schema.connections).where(where(tenantId)),
    db().update(schema.tenants).set({ hubspotPortalId: null }).where(eq(schema.tenants.id, tenantId)),
  ]);
  if (conn?.refreshTokenEnc) {
    try { await revokeRefreshToken(decrypt(conn.refreshTokenEnc, tokenContext(tenantId, conn.id))); } catch { /* best effort */ }
  }
}

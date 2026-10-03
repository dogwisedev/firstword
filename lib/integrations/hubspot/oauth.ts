// lib/integrations/hubspot/oauth.ts — HubSpot's OAuth endpoints, and nothing else.
import { sign, verify } from '../../core/crypto';
import { apiBase, authBase, credentials, redirectUri, HUBSPOT_SCOPES } from './config';

export type Tokens = { accessToken: string; refreshToken: string; expiresAt: Date };
export type TokenInfo = { hubId: string; hubDomain: string | null; user: string | null; scopes: string[] };

/** HubSpot refused the token request. `revoked` means the customer must connect again. */
export class HubSpotAuthError extends Error {
  constructor(public status: number, public revoked: boolean, message: string) { super(message); }
}

// ── Install link and state ──────────────────────────────────────────────────
const STATE_TTL_MS = 10 * 60 * 1000;
export type InstallState = { t: string; u: string; n: string; e: number };

/**
 * The state parameter is signed and names the workspace and user who started the
 * connection, plus a nonce that must match a cookie in the same browser. So a callback
 * can't be replayed, forged, or completed in someone else's session.
 */
export function createState(tenantId: string, userId: string): { state: string; nonce: string } {
  const nonce = crypto.randomUUID();
  const payload: InstallState = { t: tenantId, u: userId, n: nonce, e: Date.now() + STATE_TTL_MS };
  return { state: sign(JSON.stringify(payload)), nonce };
}

export function readState(state: string | null | undefined): InstallState | null {
  if (!state) return null;
  const raw = verify(state);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as InstallState;
    if (typeof p.t !== 'string' || typeof p.u !== 'string' || typeof p.n !== 'string') return null;
    return p.e > Date.now() ? p : null;
  } catch { return null; }
}

export function installUrl(state: string): string {
  const { clientId } = credentials();
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri(), scope: HUBSPOT_SCOPES.join(' '), state });
  return `${authBase()}/oauth/authorize?${q}`;
}

// ── Tokens ──────────────────────────────────────────────────────────────────
async function tokenRequest(params: Record<string, string>, previousRefresh?: string): Promise<Tokens> {
  const { clientId, clientSecret } = credentials();
  const res = await fetch(`${apiBase()}/oauth/v1/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri() }),
  });
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(body.status ?? body.error ?? '');
    // BAD_REFRESH_TOKEN / invalid_grant: uninstalled, or the token was revoked.
    const revoked = res.status === 400 && /BAD_REFRESH_TOKEN|invalid_grant|BAD_AUTH_CODE/i.test(code);
    throw new HubSpotAuthError(res.status, revoked, `HubSpot token request failed (${res.status} ${code})`);
  }
  const refreshToken = (body.refresh_token as string | undefined) ?? previousRefresh;
  if (typeof body.access_token !== 'string' || !refreshToken) throw new HubSpotAuthError(res.status, false, 'HubSpot returned no token');
  const expiresIn = Number(body.expires_in) || 1800;
  return { accessToken: body.access_token, refreshToken, expiresAt: new Date(Date.now() + expiresIn * 1000) };
}

export const exchangeCode = (code: string) => tokenRequest({ grant_type: 'authorization_code', code });

export const refreshTokens = (refreshToken: string) =>
  tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }, refreshToken);

/** Which portal and user a fresh access token belongs to, and the scopes granted. */
export async function tokenInfo(accessToken: string): Promise<TokenInfo> {
  const res = await fetch(`${apiBase()}/oauth/v1/access-tokens/${encodeURIComponent(accessToken)}`);
  if (!res.ok) throw new HubSpotAuthError(res.status, false, `HubSpot token lookup failed (${res.status})`);
  const b = await res.json() as { hub_id?: number | string; hub_domain?: string; user?: string; scopes?: string[] };
  if (b.hub_id == null) throw new HubSpotAuthError(res.status, false, 'HubSpot token lookup returned no portal');
  return { hubId: String(b.hub_id), hubDomain: b.hub_domain ?? null, user: b.user ?? null, scopes: b.scopes ?? [] };
}

/** Best effort: tells HubSpot to forget the refresh token on disconnect. */
export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  try { await fetch(`${apiBase()}/oauth/v1/refresh-tokens/${encodeURIComponent(refreshToken)}`, { method: 'DELETE' }); }
  catch { /* the connection is removed on our side regardless */ }
}

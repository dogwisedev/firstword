// lib/integrations/google/oauth.ts — Google's OAuth endpoints for connecting a Gmail mailbox.
import { authUrl, googleCredentials, gmailRedirectUri, GMAIL_SCOPES, revokeUrl, tokenUrl, userinfoUrl } from './config';

export type GoogleTokens = { accessToken: string; refreshToken: string; expiresAt: Date; scopes: string[] };

export class GoogleAuthError extends Error {
  constructor(public status: number, public revoked: boolean, message: string) { super(message); }
}

/** prompt=consent makes Google always return a refresh token, even on a reconnect. */
export function gmailInstallUrl(state: string, loginHint?: string): string {
  const { clientId } = googleCredentials();
  const q = new URLSearchParams({
    client_id: clientId, redirect_uri: gmailRedirectUri(), response_type: 'code', scope: GMAIL_SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state,
    ...(loginHint ? { login_hint: loginHint } : {}),
  });
  return `${authUrl()}?${q}`;
}

async function tokenRequest(params: Record<string, string>, previousRefresh?: string): Promise<GoogleTokens> {
  const { clientId, clientSecret } = googleCredentials();
  const res = await fetch(tokenUrl(), {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ ...params, client_id: clientId, client_secret: clientSecret }),
  });
  const b = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    // invalid_grant: access revoked, password changed, or the grant expired.
    const revoked = res.status === 400 && b.error === 'invalid_grant';
    throw new GoogleAuthError(res.status, revoked, `Google token request failed (${res.status} ${String(b.error ?? '')})`);
  }
  const refreshToken = (b.refresh_token as string | undefined) ?? previousRefresh;
  if (typeof b.access_token !== 'string' || !refreshToken) throw new GoogleAuthError(res.status, false, 'Google returned no refresh token');
  return {
    accessToken: b.access_token, refreshToken,
    expiresAt: new Date(Date.now() + (Number(b.expires_in) || 3600) * 1000),
    scopes: String(b.scope ?? '').split(' ').filter(Boolean),
  };
}

export const exchangeGoogleCode = (code: string) =>
  tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: gmailRedirectUri() });

export const refreshGoogleTokens = (refreshToken: string) =>
  tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken }, refreshToken);

export async function googleEmail(accessToken: string): Promise<{ email: string; verified: boolean }> {
  const res = await fetch(userinfoUrl(), { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw new GoogleAuthError(res.status, false, `Google userinfo failed (${res.status})`);
  const b = await res.json() as { email?: string; email_verified?: boolean };
  if (!b.email) throw new GoogleAuthError(res.status, false, 'Google returned no email address');
  return { email: b.email.toLowerCase(), verified: b.email_verified !== false };
}

export async function revokeGoogleToken(token: string): Promise<void> {
  try { await fetch(`${revokeUrl()}?token=${encodeURIComponent(token)}`, { method: 'POST' }); } catch { /* best effort */ }
}

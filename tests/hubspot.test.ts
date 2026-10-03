import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { HUBSPOT_SCOPES } from '../lib/integrations/hubspot/config';
import { createState, readState, installUrl, refreshTokens, HubSpotAuthError } from '../lib/integrations/hubspot/oauth';
import { sign } from '../lib/core/crypto';

beforeEach(() => {
  process.env.TOKEN_SIGNING_SECRET = 'x'.repeat(40);
  process.env.HUBSPOT_CLIENT_ID = 'client-123';
  process.env.HUBSPOT_CLIENT_SECRET = 'secret-456';
  process.env.APP_URL = 'https://firstword-psi.vercel.app/';
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('HubSpot app config', () => {
  it('requests exactly the scopes the HubSpot app declares', () => {
    const meta = JSON.parse(readFileSync('hubspot/src/app/app-hsmeta.json', 'utf8'));
    expect([...HUBSPOT_SCOPES].sort()).toEqual([...meta.config.auth.requiredScopes].sort());
  });
  it('uses a redirect URL the HubSpot app allows', () => {
    const meta = JSON.parse(readFileSync('hubspot/src/app/app-hsmeta.json', 'utf8'));
    const url = new URL(installUrl('s'));
    expect(meta.config.auth.redirectUrls).toContain(url.searchParams.get('redirect_uri'));
    expect(url.searchParams.get('scope')).toBe(HUBSPOT_SCOPES.join(' '));
    expect(url.searchParams.get('client_id')).toBe('client-123');
  });
});

describe('install state', () => {
  it('round-trips the workspace, user and nonce', () => {
    const { state, nonce } = createState('t1', 'u1');
    expect(readState(state)).toMatchObject({ t: 't1', u: 'u1', n: nonce });
  });
  it('rejects forged, edited and missing state', () => {
    expect(readState(null)).toBeNull();
    expect(readState('garbage')).toBeNull();
    const { state } = createState('t1', 'u1');
    const edited = Buffer.from(JSON.stringify({ t: 't2', u: 'u1', n: 'x', e: Date.now() + 60_000 })).toString('base64url') + state.slice(state.lastIndexOf('.'));
    expect(readState(edited)).toBeNull();
  });
  it('expires after 10 minutes', () => {
    vi.useFakeTimers();
    const { state } = createState('t1', 'u1');
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(readState(state)).toBeNull();
  });
  it('rejects a validly signed payload of the wrong shape', () => {
    expect(readState(sign(JSON.stringify({ e: Date.now() + 60_000 })))).toBeNull();
  });
});

describe('token refresh', () => {
  it('keeps the old refresh token when HubSpot omits a new one', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ access_token: 'a2', expires_in: 1800 }), { status: 200 }));
    const t = await refreshTokens('r1');
    expect(t).toMatchObject({ accessToken: 'a2', refreshToken: 'r1' });
    expect(t.expiresAt.getTime()).toBeGreaterThan(Date.now() + 1700_000);
  });
  it('flags an uninstalled app as revoked', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ status: 'BAD_REFRESH_TOKEN' }), { status: 400 }));
    await expect(refreshTokens('r1')).rejects.toMatchObject({ revoked: true });
  });
  it('treats HubSpot outages as temporary', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('down', { status: 502 }));
    const err = await refreshTokens('r1').catch(e => e);
    expect(err).toBeInstanceOf(HubSpotAuthError);
    expect(err.revoked).toBe(false);
  });
});

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { buildMime, formatAddress } from '../lib/integrations/google/mime';
import { gmailInstallUrl, refreshGoogleTokens, exchangeGoogleCode } from '../lib/integrations/google/oauth';

const part = (raw: string, type: string) => {
  const m = raw.match(new RegExp(`Content-Type: ${type}; charset="UTF-8"\\r\\nContent-Transfer-Encoding: base64\\r\\n\\r\\n([A-Za-z0-9+/=\\r\\n]+?)\\r\\n(--|$)`));
  return m ? Buffer.from(m[1]!.replace(/\r\n/g, ''), 'base64').toString('utf8') : null;
};

describe('email builder', () => {
  it('builds text + HTML with unsubscribe headers', () => {
    const raw = buildMime({ from: formatAddress('sam@harbor.test', 'Sam Reed'), to: 'dana@x.test', subject: 'Your quote', text: 'Hi Dana', html: '<p>Hi Dana</p>',
      unsubscribeUrl: 'https://app.firstword.io/u/abc', unsubscribeMailto: 'unsub@firstword.io' });
    expect(raw).toContain('From: "Sam Reed" <sam@harbor.test>');
    expect(raw).toContain('List-Unsubscribe: <https://app.firstword.io/u/abc>, <mailto:unsub@firstword.io>');
    expect(raw).toContain('List-Unsubscribe-Post: List-Unsubscribe=One-Click');
    expect(raw).toMatch(/Content-Type: multipart\/alternative; boundary="fw_[a-f0-9]+"/);
    expect(part(raw, 'text/plain')).toBe('Hi Dana');
    expect(part(raw, 'text/html')).toBe('<p>Hi Dana</p>');
  });
  it('encodes accents and emoji in subjects, names and bodies', () => {
    const raw = buildMime({ from: formatAddress('j@x.test', 'José Núñez'), to: 'a@b.test', subject: 'Olá 👋 café', text: 'Merci beaucoup ✨' });
    expect(raw).toContain(`Subject: =?UTF-8?B?${Buffer.from('Olá 👋 café').toString('base64')}?=`);
    expect(raw).toContain(`From: =?UTF-8?B?${Buffer.from('José Núñez').toString('base64')}?= <j@x.test>`);
    const body = raw.split('\r\n\r\n')[1]!;
    expect(Buffer.from(body.replace(/\r\n/g, ''), 'base64').toString('utf8')).toBe('Merci beaucoup ✨');
  });
  it('blocks header injection', () => {
    const raw = buildMime({ from: 'a@b.test', to: 'c@d.test', subject: 'Hi\r\nBcc: victim@evil.test', text: 'x' });
    expect(raw).not.toMatch(/^Bcc:/m);
    expect(() => formatAddress('a@b.test\r\nBcc: x@y.z')).toThrow();
    expect(formatAddress('a@b.test', 'Eve"\r\nBcc: x@y.z')).toBe('"Eve\\" Bcc: x@y.z" <a@b.test>');
  });
  it('wraps long base64 lines at 76 characters', () => {
    const raw = buildMime({ from: 'a@b.test', to: 'c@d.test', subject: 'x', text: 'y'.repeat(5000) });
    expect(raw.split('\r\n').every(l => l.length <= 998)).toBe(true);
    expect(Math.max(...raw.split('\r\n\r\n')[1]!.split('\r\n').map(l => l.length))).toBe(76);
  });
});

describe('Google OAuth', () => {
  beforeEach(() => { process.env.GOOGLE_CLIENT_ID = 'cid'; process.env.GOOGLE_CLIENT_SECRET = 'sec'; process.env.APP_URL = 'https://app.firstword.io'; });
  afterEach(() => vi.restoreAllMocks());
  it('asks only to send, offline, with consent', () => {
    const u = new URL(gmailInstallUrl('st', 'alma@firstword.io'));
    expect(u.searchParams.get('scope')).toBe('openid email https://www.googleapis.com/auth/gmail.send');
    expect(u.searchParams.get('scope')).not.toMatch(/readonly|metadata|modify|mail\.google\.com/);
    expect(u.searchParams.get('redirect_uri')).toBe('https://app.firstword.io/api/connections/google/callback');
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('prompt')).toBe('consent');
    expect(u.searchParams.get('login_hint')).toBe('alma@firstword.io');
  });
  it('reads granted scopes, keeps the refresh token on refresh, flags revoked access', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    f.mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'a1', refresh_token: 'r1', expires_in: 3599, scope: 'openid https://www.googleapis.com/auth/gmail.send' })));
    expect((await exchangeGoogleCode('c')).scopes).toContain('https://www.googleapis.com/auth/gmail.send');
    f.mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'a2', expires_in: 3599 })));
    expect(await refreshGoogleTokens('r1')).toMatchObject({ accessToken: 'a2', refreshToken: 'r1' });
    f.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }));
    await expect(refreshGoogleTokens('r1')).rejects.toMatchObject({ revoked: true });
  });
});

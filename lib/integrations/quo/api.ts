// lib/integrations/quo/api.ts — Quo's public API (https://api.quo.com). Quo uses an API key
// in the Authorization header with no "Bearer" prefix. Rate limit: 10 requests a second.
const base = () => (process.env.QUO_API_BASE ?? 'https://api.quo.com').replace(/\/+$/, '');

export class QuoApiError extends Error {
  constructor(public status: number, public code: string | null, public title: string | null, message: string) { super(message); }
}

export async function quo<T>(apiKey: string, path: string, init: RequestInit = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${base()}${path}`, {
      ...init, signal: init.signal ?? AbortSignal.timeout(15_000),
      headers: { Authorization: apiKey, 'Content-Type': 'application/json', Accept: 'application/json', ...(init.headers ?? {}) },
    });
    if (res.status === 429 && attempt < 2) { await new Promise(r => setTimeout(r, 1200 * (attempt + 1))); continue; }
    if (res.status === 204) return undefined as T;
    const body = await res.json().catch(() => ({})) as { message?: string; code?: string; title?: string };
    if (!res.ok) throw new QuoApiError(res.status, body.code ?? null, body.title ?? null, body.message || body.title || `Quo returned ${res.status}`);
    return body as T;
  }
}

export type QuoNumber = { id: string; number: string; name: string; formattedNumber: string | null; users: { id: string; email: string; firstName: string | null; lastName: string | null }[];
  restrictions?: { messaging?: { US?: string; CA?: string; Intl?: string } } };

export const listNumbers = (key: string) => quo<{ data: QuoNumber[] }>(key, '/v1/phone-numbers').then(r => r.data);
export const sendText = (key: string, m: { content: string; from: string; to: string; userId?: string }) =>
  quo<{ data: { id: string; status: string } }>(key, '/v1/messages', { method: 'POST', body: JSON.stringify({ content: m.content, from: m.from, to: [m.to], ...(m.userId ? { userId: m.userId } : {}) }) }).then(r => r.data);
export const createMessageWebhook = (key: string, url: string) =>
  quo<{ data: { id: string; key: string; orgId: string } }>(key, '/v1/webhooks/messages', { method: 'POST', body: JSON.stringify({ url, events: ['message.received'], resourceIds: ['*'], label: 'Firstword', status: 'enabled' }) }).then(r => r.data);
export const deleteWebhook = (key: string, id: string) => quo<void>(key, `/v1/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });

/** Quo's error codes that need their own message (from the API spec). */
export const QUO_ERRORS = { a2pNotApproved: '0206400', dailyCap: '0204403' } as const;

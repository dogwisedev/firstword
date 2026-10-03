// lib/integrations/hubspot/api.ts — calls to HubSpot's API on behalf of a workspace.
import { apiBase } from './config';
import { hubspotAccessToken } from './connection';

export class HubSpotApiError extends Error {
  constructor(public status: number, public body: string) { super(`HubSpot API ${status}: ${body.slice(0, 200)}`); }
}

/** fetch() with the workspace's token. Retries once on an expired token and once on rate limiting. */
export async function hubspotFetch(tenantId: string, path: string, init: RequestInit = {}): Promise<Response> {
  const call = async (token: string) => fetch(`${apiBase()}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });

  let res = await call(await hubspotAccessToken(tenantId));
  if (res.status === 401) res = await call(await hubspotAccessToken(tenantId, { force: true }));
  if (res.status === 429) {
    const wait = Math.min(Number(res.headers.get('Retry-After')) || 1, 10);
    await new Promise(r => setTimeout(r, wait * 1000));
    res = await call(await hubspotAccessToken(tenantId));
  }
  return res;
}

export async function hubspotJson<T>(tenantId: string, path: string, init?: RequestInit): Promise<T> {
  const res = await hubspotFetch(tenantId, path, init);
  if (!res.ok) throw new HubSpotApiError(res.status, await res.text());
  return res.json() as Promise<T>;
}

export type HubSpotOwner = { id: string; email: string | null; firstName?: string; lastName?: string; archived?: boolean };

export async function listOwners(tenantId: string): Promise<HubSpotOwner[]> {
  const owners: HubSpotOwner[] = [];
  let after: string | undefined;
  do {
    const q = new URLSearchParams({ limit: '100', archived: 'false', ...(after ? { after } : {}) });
    const page = await hubspotJson<{ results: HubSpotOwner[]; paging?: { next?: { after: string } } }>(tenantId, `/crm/v3/owners?${q}`);
    owners.push(...page.results);
    after = page.paging?.next?.after;
  } while (after);
  return owners;
}

export type AccountDetails = { portalId: number; timeZone?: string; uiDomain?: string; companyCurrency?: string };

export const accountDetails = (tenantId: string) => hubspotJson<AccountDetails>(tenantId, '/account-info/v3/details');

// lib/integrations/hubspot/search.ts — finding records for triggers, and a deal's contacts.
import { hubspotJson } from './api';
import { toFilterGroups } from './properties';
import type { ConditionGroups } from '../../../db/schema';

export type CrmObject = 'contact' | 'deal';
const plural = (o: CrmObject) => (o === 'contact' ? 'contacts' : 'deals');
/** Contacts and deals name their "last modified" property differently. */
export const MODIFIED = { contact: 'lastmodifieddate', deal: 'hs_lastmodifieddate' } as const;

export type Hit = { id: string; modifiedAt: number };

/** One page of matches, oldest change first, optionally only those changed since `sinceMs`. */
export async function searchPage(tenantId: string, object: CrmObject, conditions: ConditionGroups, sinceMs: number | null, after?: string) {
  const mod = MODIFIED[object];
  const filterGroups = toFilterGroups(conditions).map(g => ({
    filters: sinceMs === null ? g.filters : [...g.filters, { propertyName: mod, operator: 'GTE', value: String(sinceMs) }],
  }));
  const res = await hubspotJson<{ total: number; results: { id: string; properties: Record<string, string | null> }[]; paging?: { next?: { after: string } } }>(
    tenantId, `/crm/v3/objects/${plural(object)}/search`, {
      method: 'POST',
      body: JSON.stringify({ filterGroups, sorts: [{ propertyName: mod, direction: 'ASCENDING' }], properties: [mod], limit: 100, ...(after ? { after } : {}) }),
    });
  return {
    hits: res.results.map(r => ({ id: String(r.id), modifiedAt: Date.parse(r.properties[mod] ?? '') || 0 })),
    next: res.paging?.next?.after,
  };
}

/**
 * Contacts on each deal. HubSpot deals have no built-in primary contact, so "primary" means
 * the contact with a label containing "primary" if there is one, otherwise the first listed.
 */
export async function dealContacts(tenantId: string, dealIds: string[], which: 'primary' | 'all'): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (let i = 0; i < dealIds.length; i += 100) {
    const res = await hubspotJson<{ results: { from: { id: string }; to: { toObjectId: number | string; associationTypes?: { label?: string | null }[] }[] }[] }>(
      tenantId, '/crm/v4/associations/deals/contacts/batch/read', { method: 'POST', body: JSON.stringify({ inputs: dealIds.slice(i, i + 100).map(id => ({ id })) }) });
    for (const r of res.results) {
      const all = r.to.map(t => ({ id: String(t.toObjectId), primary: (t.associationTypes ?? []).some(a => /primary/i.test(a.label ?? '')) }));
      out.set(String(r.from.id), which === 'all' ? all.map(c => c.id) : [(all.find(c => c.primary) ?? all[0])?.id].filter((x): x is string => !!x));
    }
  }
  return out;
}

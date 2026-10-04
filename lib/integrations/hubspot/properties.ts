// lib/integrations/hubspot/properties.ts — the customer's contact and deal properties
// (for the field picker and trigger builder), and counting how many records match a trigger.
import { redis } from '../../core/redis';
import { tenantKey } from '../../core/keys';
import { hubspotJson, listOwners } from './api';
import type { ConditionGroups } from '../../../db/schema';

export type CrmObject = 'contact' | 'deal';
export type Property = {
  name: string; label: string; type: string; fieldType: string; group: string;
  options?: { label: string; value: string }[];
};

const plural = (o: CrmObject) => (o === 'contact' ? 'contacts' : 'deals');
const CACHE_SECONDS = 600;

export async function listProperties(tenantId: string, object: CrmObject): Promise<Property[]> {
  const key = tenantKey(tenantId, 'hubspot', 'props', object);
  try {
    const hit = await redis().get<Property[]>(key);
    if (hit) return hit;
  } catch { /* cache is optional */ }

  const raw = await hubspotJson<{ results: {
    name: string; label: string; type: string; fieldType: string; groupName: string; hidden?: boolean;
    referencedObjectType?: string | null;
    options?: { label: string; value: string; hidden?: boolean }[];
  }[] }>(tenantId, `/crm/v3/properties/${plural(object)}`);

  // Owner properties (Deal owner, Contact owner…) store an owner ID, and HubSpot doesn't list
  // the owners in the property, so fill the dropdown from the workspace's HubSpot users.
  const isOwner = (p: { name: string; referencedObjectType?: string | null }) => p.referencedObjectType === 'OWNER' || p.name === 'hubspot_owner_id';
  let owners: { label: string; value: string }[] = [];
  if (raw.results.some(p => !p.hidden && isOwner(p))) {
    try {
      owners = (await listOwners(tenantId)).filter(o => !o.archived)
        .map(o => ({ value: String(o.id), label: [o.firstName, o.lastName].filter(Boolean).join(' ') || o.email || `Owner ${o.id}` }))
        .sort((a, b) => a.label.localeCompare(b.label));
    } catch { /* fall back to typing the ID */ }
  }

  // Deal stage and Pipeline store IDs, and HubSpot keeps their names in its pipeline
  // settings rather than in the property, so build those dropdowns from the pipelines.
  let pipelines: { value: string; label: string }[] = [], stages: { value: string; label: string }[] = [];
  if (object === 'deal') {
    try {
      const pl = (await hubspotJson<{ results: { id: string; label: string; archived?: boolean; stages: { id: string; label: string; archived?: boolean }[] }[] }>(
        tenantId, '/crm/v3/pipelines/deals')).results.filter(x => !x.archived);
      pipelines = pl.map(x => ({ value: String(x.id), label: x.label }));
      stages = pl.flatMap(x => x.stages.filter(st => !st.archived)
        .map(st => ({ value: String(st.id), label: pl.length > 1 ? `${st.label} (${x.label})` : st.label })));
    } catch { /* keep whatever the property lists */ }
  }
  const optionsFor = (name: string) => (name === 'dealstage' && stages.length ? stages : name === 'pipeline' && pipelines.length ? pipelines : null);

  const props: Property[] = raw.results
    .filter(p => !p.hidden)
    .map(p => ({
      name: p.name, label: p.label || p.name, type: p.type, fieldType: p.fieldType, group: p.groupName,
      ...(optionsFor(p.name) ? { options: optionsFor(p.name)! }
        : isOwner(p) && owners.length ? { options: owners }
        : p.options?.length ? { options: p.options.filter(o => !o.hidden).map(o => ({ label: o.label, value: o.value })) } : {}),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  try { await redis().set(key, props, { ex: CACHE_SECONDS }); } catch { /* ignore */ }
  return props;
}

const OP: Record<string, string> = {
  eq: 'EQ', neq: 'NEQ', contains: 'CONTAINS_TOKEN', known: 'HAS_PROPERTY', unknown: 'NOT_HAS_PROPERTY',
  gt: 'GT', lt: 'LT', before: 'LT', after: 'GT',
};

/** Dates typed as YYYY-MM-DD become midnight UTC in milliseconds, which is what HubSpot compares. */
function filterValue(operator: string, value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if ((operator === 'before' || operator === 'after') && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    return String(Date.parse(`${value}T00:00:00Z`));
  }
  return String(value);
}

export function toFilterGroups(groups: ConditionGroups) {
  return groups.map(g => ({
    filters: g.map(c => {
      const v = filterValue(c.operator, c.value);
      return { propertyName: c.property, operator: OP[c.operator] ?? 'EQ', ...(v !== undefined && c.operator !== 'known' && c.operator !== 'unknown' ? { value: v } : {}) };
    }),
  }));
}

export async function countMatches(tenantId: string, object: CrmObject, groups: ConditionGroups): Promise<number> {
  const res = await hubspotJson<{ total: number }>(tenantId, `/crm/v3/objects/${plural(object)}/search`, {
    method: 'POST',
    body: JSON.stringify({ filterGroups: toFilterGroups(groups), limit: 1, properties: ['hs_object_id'] }),
  });
  return res.total;
}

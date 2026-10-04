// lib/integrations/hubspot/records.ts — reading contacts and deals in bulk, logging sent
// emails on the timeline, and finding replies.
import { hubspotJson } from './api';

type Props = Record<string, string | null>;

export async function readRecords(tenantId: string, object: 'contacts' | 'deals', ids: string[], properties: string[]): Promise<Map<string, Props>> {
  const out = new Map<string, Props>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 100) {
    const r = await hubspotJson<{ results: { id: string; properties: Props }[] }>(tenantId, `/crm/v3/objects/${object}/batch/read`, {
      method: 'POST', body: JSON.stringify({ properties: [...new Set(properties)], inputs: unique.slice(i, i + 100).map(id => ({ id })) }),
    });
    for (const x of r.results) out.set(String(x.id), x.properties);
  }
  return out;
}

/**
 * Logs a sent email on the contact (and deal) timeline. HubSpot's built-in association
 * types: 198 = email to contact, 210 = email to deal.
 */
export async function logEmail(tenantId: string, e: {
  contactId: string; dealId: string | null; ownerId: string | null; subject: string; html: string; text: string;
  from: { email: string; name?: string | null }; to: string; sentAt: Date;
}) {
  const [first, ...rest] = (e.from.name ?? '').split(' ');
  return hubspotJson<{ id: string }>(tenantId, '/crm/v3/objects/emails', {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        hs_timestamp: e.sentAt.toISOString(), hs_email_direction: 'EMAIL', hs_email_status: 'SENT',
        hs_email_subject: e.subject, hs_email_html: e.html, hs_email_text: e.text,
        hs_email_headers: JSON.stringify({ from: { email: e.from.email, firstName: first ?? '', lastName: rest.join(' ') }, to: [{ email: e.to }] }),
        ...(e.ownerId ? { hubspot_owner_id: e.ownerId } : {}),
      },
      associations: [
        { to: { id: e.contactId }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 198 }] },
        ...(e.dealId ? [{ to: { id: e.dealId }, types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 210 }] }] : []),
      ],
    }),
  });
}

/** Contact ids that sent an email into HubSpot (a reply) since `sinceMs`, oldest first. */
export async function repliesSince(tenantId: string, sinceMs: number): Promise<{ contactIds: string[]; latest: number }> {
  const contacts = new Set<string>();
  let latest = sinceMs, after: string | undefined;
  for (let page = 0; page < 10; page++) {
    const r = await hubspotJson<{ results: { id: string; properties: Props }[]; paging?: { next?: { after: string } } }>(tenantId, '/crm/v3/objects/emails/search', {
      method: 'POST',
      body: JSON.stringify({
        filterGroups: [{ filters: [{ propertyName: 'hs_email_direction', operator: 'EQ', value: 'INCOMING_EMAIL' }, { propertyName: 'hs_timestamp', operator: 'GTE', value: String(sinceMs) }] }],
        sorts: [{ propertyName: 'hs_timestamp', direction: 'ASCENDING' }], properties: ['hs_timestamp'], limit: 100, ...(after ? { after } : {}),
      }),
    });
    if (r.results.length) {
      const assoc = await hubspotJson<{ results: { from: { id: string }; to: { toObjectId: string | number }[] }[] }>(tenantId, '/crm/v4/associations/emails/contacts/batch/read', {
        method: 'POST', body: JSON.stringify({ inputs: r.results.map(x => ({ id: x.id })) }),
      });
      for (const a of assoc.results) for (const t of a.to) contacts.add(String(t.toObjectId));
      for (const x of r.results) latest = Math.max(latest, Date.parse(x.properties.hs_timestamp ?? '') || 0);
    }
    after = r.paging?.next?.after;
    if (!after) break;
  }
  return { contactIds: [...contacts], latest };
}

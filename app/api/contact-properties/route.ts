// GET /api/contact-properties?object=contact|deal — the fields triggers and messages can use,
// from HubSpot in HubSpot mode, or Firstword's own fields (built-ins + spreadsheet columns).
import { and, eq } from 'drizzle-orm';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { listProperties } from '@/lib/integrations/hubspot/properties';
import { HubSpotNotConnectedError } from '@/lib/integrations/hubspot/connection';
import { FIRSTWORD_FIELDS, sourceOf } from '@/lib/contacts/source';

export const GET = withWorkspace(async ({ ctx }, req) => {
  const object = new URL(req.url).searchParams.get('object');
  if (object !== 'contact' && object !== 'deal') return fail(400, 'invalid');
  if (sourceOf(ctx) === 'firstword') {
    if (object === 'deal') return json({ properties: [] });
    const [defs, senders] = await Promise.all([
      db().select().from(schema.fieldDefinitions).where(and(eq(schema.fieldDefinitions.tenantId, ctx.tenantId), eq(schema.fieldDefinitions.scope, 'contact'))),
      db().select({ id: schema.senders.id, name: schema.senders.name, email: schema.senders.email }).from(schema.senders).where(eq(schema.senders.tenantId, ctx.tenantId)),
    ]);
    return json({ properties: [
      ...FIRSTWORD_FIELDS.map(f => ({ name: f.key, label: f.label, type: 'string', fieldType: 'text', group: 'contact' })),
      ...defs.map(d => ({ name: d.key, label: d.label, type: 'string', fieldType: 'text', group: 'spreadsheet' })),
      { name: 'owner', label: 'Owner', type: 'enumeration', fieldType: 'select', group: 'contact', options: senders.map(s => ({ value: s.id, label: s.name || s.email })) },
      { name: 'source', label: 'Added from', type: 'enumeration', fieldType: 'select', group: 'contact',
        options: [{ value: 'import', label: 'A spreadsheet' }, { value: 'manual', label: 'Added by hand' }, { value: 'quo', label: 'Quo' }] },
    ] });
  }
  try { return json({ properties: await listProperties(ctx.tenantId, object) }); }
  catch (err) {
    if (err instanceof HubSpotNotConnectedError) return fail(409, err.reason);
    return fail(502, 'hubspot_unavailable');
  }
});

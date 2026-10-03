// lib/integrations/hubspot/sync.ts — pulls workspace setup from HubSpot after connecting.
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { accountDetails, listOwners } from './api';

/** HubSpot users become senders. Owners no longer in HubSpot are switched off, not deleted. */
export async function syncOwners(tenantId: string): Promise<number> {
  const owners = (await listOwners(tenantId)).filter(o => o.email && !o.archived);
  const s = schema.senders;
  if (owners.length) {
    await db().insert(s).values(owners.map(o => ({
      tenantId,
      hubspotOwnerId: String(o.id),
      email: o.email!.toLowerCase(),
      name: [o.firstName, o.lastName].filter(Boolean).join(' ') || null,
    }))).onConflictDoUpdate({
      target: [s.tenantId, s.hubspotOwnerId],
      set: { email: sql`excluded.email`, name: sql`excluded.name`, active: true },
    });
  }
  const ids = owners.map(o => String(o.id));
  await db().update(s).set({ active: false })
    .where(ids.length ? and(eq(s.tenantId, tenantId), notInArray(s.hubspotOwnerId, ids)) : eq(s.tenantId, tenantId));
  return owners.length;
}

/** Uses the portal's timezone as the workspace default (changeable later in settings). */
export async function applyPortalTimezone(tenantId: string): Promise<string | null> {
  const { timeZone } = await accountDetails(tenantId);
  if (!timeZone) return null;
  await db().update(schema.tenantSettings).set({ defaultTimezone: timeZone }).where(eq(schema.tenantSettings.tenantId, tenantId));
  return timeZone;
}

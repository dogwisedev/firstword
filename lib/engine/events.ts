// lib/engine/events.ts — records what happens, for the activity feed and reports.
// Never throws: a lost event must not stop a send or an unsubscribe.
import { db, schema } from '../core/db';

export type EventType = typeof schema.events.$inferInsert['type'];
export type EventInput = { type: EventType; campaignId?: string | null; enrollmentId?: string | null; messageId?: string | null; contactId?: string | null; detail?: string | null };

export async function recordEvents(tenantId: string, list: EventInput[]): Promise<void> {
  if (!list.length) return;
  try {
    await db().insert(schema.events).values(list.map(e => ({ tenantId, ...e, detail: e.detail?.slice(0, 500) ?? null })));
  } catch (err) { console.error('[events] not recorded', (err as Error).message.slice(0, 200)); }
}
export const recordEvent = (tenantId: string, e: EventInput) => recordEvents(tenantId, [e]);

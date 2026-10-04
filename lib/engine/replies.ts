// lib/engine/replies.ts — stops sequences for contacts who replied. Replies are found via
// HubSpot: when a sender's inbox is connected to HubSpot, incoming emails are logged there.
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import type { TenantContext } from '../core/context';
import { repliesSince } from '../integrations/hubspot/records';
import { recordEvents } from './events';

const OVERLAP_MS = 2 * 60 * 1000;
const FIRST_LOOK_BACK_MS = 60 * 60 * 1000;
const { enrollments: E, campaigns: CA, messages: M, connections: CO } = schema;

export async function checkReplies(ctx: TenantContext, now = new Date()): Promise<{ replied: number }> {
  const hub = (await db().select().from(CO).where(and(eq(CO.tenantId, ctx.tenantId), eq(CO.provider, 'hubspot'))).limit(1))[0];
  if (!hub) return { replied: 0 };
  const meta = (hub.meta ?? {}) as { repliesCursor?: number };
  const since = (meta.repliesCursor ?? now.getTime() - FIRST_LOOK_BACK_MS) - OVERLAP_MS;
  const { contactIds, latest } = await repliesSince(ctx.tenantId, since);

  let replied = 0;
  if (contactIds.length) {
    const stopped = await db().update(E).set({ status: 'stopped', endedAt: now, endReason: 'Replied', nextSendAt: null })
      .where(and(eq(E.tenantId, ctx.tenantId), eq(E.status, 'active'), inArray(E.contactId, contactIds),
        inArray(E.campaignId, db().select({ id: CA.id }).from(CA).where(and(eq(CA.tenantId, ctx.tenantId), eq(CA.stopOnReply, true))))))
      .returning({ id: E.id, campaignId: E.campaignId, contactId: E.contactId });
    replied = stopped.length;
    await recordEvents(ctx.tenantId, stopped.map(s => ({ type: 'replied' as const, campaignId: s.campaignId, enrollmentId: s.id, contactId: s.contactId, detail: 'Reply logged in HubSpot' })));
    if (stopped.length) await db().update(M).set({ repliedAt: now })
      .where(and(eq(M.tenantId, ctx.tenantId), inArray(M.enrollmentId, stopped.map(s => s.id)), isNull(M.repliedAt)));
  }
  // Move the cursor forward: to the newest reply seen, or to now if there were none.
  const cursor = contactIds.length ? Math.max(latest, since + OVERLAP_MS) : now.getTime();
  await db().update(CO).set({ meta: sql`${CO.meta} || ${JSON.stringify({ repliesCursor: cursor })}::jsonb` }).where(eq(CO.id, hub.id));
  return { replied };
}

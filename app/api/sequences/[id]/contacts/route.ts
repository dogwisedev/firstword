// GET /api/sequences/:id/contacts — who's in the sequence, where they are, and what happened.
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { withWorkspace } from '@/lib/auth/session';
import { json } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';

const { enrollments: E, messages: M } = schema;

export const GET = withWorkspace(async ({ ctx }, _req, { params }: { params: Promise<{ id: string }> }) => {
  const id = (await params).id;
  const rows = await db().select().from(E).where(and(eq(E.tenantId, ctx.tenantId), eq(E.campaignId, id)))
    .orderBy(sql`case ${E.status} when 'active' then 0 else 1 end`, desc(E.enrolledAt)).limit(500);
  const ids = rows.map(r => r.id);
  const stats = ids.length ? await db().select({
    e: M.enrollmentId, sent: sql<number>`count(*) filter (where ${M.status} = 'sent')`.mapWith(Number),
    opened: sql<number>`count(*) filter (where ${M.openCount} > 0)`.mapWith(Number), clicked: sql<number>`count(*) filter (where ${M.clickCount} > 0)`.mapWith(Number),
    email: sql<string>`max(${M.toAddress})`,
  }).from(M).where(and(eq(M.tenantId, ctx.tenantId), inArray(M.enrollmentId, ids))).groupBy(M.enrollmentId) : [];
  const by = new Map(stats.map(s => [s.e, s]));
  return json({
    portalId: ctx.tenant.hubspotPortalId,
    contacts: rows.map(r => ({ id: r.id, contactId: r.contactId, dealId: r.dealId, status: r.status, step: r.currentStep, nextSendAt: r.nextSendAt,
      enrolledAt: r.enrolledAt, endedAt: r.endedAt, endReason: r.endReason, lastError: r.lastError, ...(by.get(r.id) ?? { sent: 0, opened: 0, clicked: 0, email: null }) })),
  });
});

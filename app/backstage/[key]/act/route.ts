// POST /backstage/<key>/act — every Backstage change. 404 unless the guard passes.
import { headers } from 'next/headers';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { backstage } from '@/lib/backstage/guard';
import { auth } from '@/lib/auth/auth';
import { db, schema } from '@/lib/core/db';
import { member } from '@/db/auth-schema';
import { audit } from '@/lib/core/audit';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('suspend'), tenantId: z.string(), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal('resume'), tenantId: z.string() }),
  z.object({ action: z.literal('pause_sending'), tenantId: z.string(), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal('resume_sending'), tenantId: z.string() }),
  z.object({ action: z.literal('set_plan'), tenantId: z.string(), plan: z.enum(['standard', 'free']) }),
  z.object({ action: z.literal('note'), tenantId: z.string(), body: z.string().trim().min(1).max(2000) }),
  z.object({ action: z.literal('impersonate'), tenantId: z.string(), userId: z.string(), reason: z.string().trim().min(3, 'Say why you’re logging in as them.').max(300) }),
]);

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const who = await backstage((await params).key);
  if (who === 'stale') return Response.json({ error: 'stale', problems: ['Log in again to use Backstage.'] }, { status: 401 });
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: 'invalid', problems: p.error.issues.map(i => i.message) }, { status: 400 });
  const a = p.data, actor = `backstage:${who.email}`, T = schema.tenants;
  const t = (await db().select({ id: T.id, status: T.status }).from(T).where(eq(T.id, a.tenantId)).limit(1))[0];
  if (!t) return Response.json({ error: 'not_found' }, { status: 404 });

  switch (a.action) {
    case 'suspend':
      await db().update(T).set({ status: 'suspended' }).where(eq(T.id, t.id));
      await audit(t.id, actor, 'backstage.suspended', undefined, { reason: a.reason, previous: t.status }); break;
    case 'resume':
      await db().update(T).set({ status: 'active' }).where(eq(T.id, t.id));
      await audit(t.id, actor, 'backstage.resumed'); break;
    case 'pause_sending':
      await db().update(T).set({ features: sql`${T.features} || '{"sendingPaused": true}'::jsonb` }).where(eq(T.id, t.id));
      await audit(t.id, actor, 'backstage.sending_paused', undefined, { reason: a.reason }); break;
    case 'resume_sending':
      await db().update(T).set({ features: sql`${T.features} - 'sendingPaused'` }).where(eq(T.id, t.id));
      await audit(t.id, actor, 'backstage.sending_resumed'); break;
    case 'set_plan':
      await db().update(T).set({ plan: a.plan }).where(eq(T.id, t.id));
      await audit(t.id, actor, 'backstage.plan_changed', a.plan); break;
    case 'note':
      await db().insert(schema.adminNotes).values({ tenantId: t.id, author: who.email, body: a.body }); break;
    case 'impersonate': {
      const isMember = await db().select({ id: member.id }).from(member).where(and(eq(member.organizationId, t.id), eq(member.userId, a.userId))).limit(1);
      if (!isMember.length) return Response.json({ error: 'not_member' }, { status: 400 });
      await audit(t.id, actor, 'backstage.logged_in_as', a.userId, { reason: a.reason });
      try { await auth.api.impersonateUser({ body: { userId: a.userId }, headers: await headers() }); }
      catch (err) { return Response.json({ error: 'failed', problems: [(err as Error).message || 'Couldn’t log in as them.'] }, { status: 400 }); }
      return Response.json({ ok: true, tenantId: t.id });
    }
  }
  return Response.json({ ok: true });
}

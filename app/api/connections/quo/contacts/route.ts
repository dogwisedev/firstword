// POST /api/connections/quo/contacts — use Quo contacts as the customer list (enable),
// sync now, or stop syncing. Contacts already synced stay in Firstword when syncing stops.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { audit } from '@/lib/core/audit';
import { ensureMemberSender, sourceOf } from '@/lib/contacts/source';
import { listTeam } from '@/lib/team/store';
import { autoLink, getQuo } from '@/lib/integrations/quo/connection';
import { setQuoSync, syncQuoContacts } from '@/lib/integrations/quo/contacts';

export const maxDuration = 60;

export const POST = withWorkspace(async ({ user, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only owners and admins can change where customer data comes from.'] });
  const body = await readBody(req, z.object({ action: z.enum(['enable', 'sync', 'disable']) }));
  if (body instanceof Response) return body;
  const q = await getQuo(ctx.tenantId);
  if (!q) return fail(409, 'not_connected', { problems: ['Connect Quo first (Text messages).'] });
  if (body.action === 'disable') { await setQuoSync(ctx.tenantId, false); await audit(ctx.tenantId, user.id, 'quo.contacts_off'); return json({ ok: true }); }
  if (q.status !== 'active') return fail(409, 'needs_reconnect', { problems: ['Quo needs reconnecting before contacts can sync.'] });
  if (body.action === 'enable') {
    const source = sourceOf(ctx);
    if (source === 'hubspot') return fail(409, 'hubspot_mode', { problems: ['This workspace’s contacts come from HubSpot. Disconnect HubSpot first to use Quo contacts instead.'] });
    if (!source) await db().update(schema.tenants).set({ contactSource: 'firstword' }).where(eq(schema.tenants.id, ctx.tenantId));
    // Team members send, and own the Quo contacts they created.
    for (const m of (await listTeam(ctx.tenantId)).members) await ensureMemberSender(ctx.tenantId, { id: m.userId, email: m.email, name: m.name });
    await autoLink(ctx.tenantId, q.meta.numbers);
  }
  const r = await syncQuoContacts(ctx.tenantId, { enable: body.action === 'enable' ? true : undefined, maxPages: 200 });
  if (body.action === 'enable') await audit(ctx.tenantId, user.id, 'quo.contacts_on', undefined, r ?? {});
  return r?.error ? fail(502, 'quo_unavailable', { problems: [r.error] }) : json({ ok: true, ...r });
});

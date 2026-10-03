import { eq } from 'drizzle-orm';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { settingsInput } from '@/lib/settings/rules';
import { audit } from '@/lib/core/audit';

export const PUT = withWorkspace(async ({ user, role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden', { problems: ['Only workspace owners and admins can change settings.'] });
  const body = await readBody(req, settingsInput);
  if (body instanceof Response) return body;
  await db().update(schema.tenantSettings).set(body).where(eq(schema.tenantSettings.tenantId, ctx.tenantId));
  await audit(ctx.tenantId, user.id, 'settings.updated');
  return json({ ok: true });
});

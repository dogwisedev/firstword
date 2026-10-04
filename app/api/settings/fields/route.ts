// PUT /api/settings/fields — workspace field values and the default booking link.
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { db, schema } from '@/lib/core/db';
import { cleanValues, knownFieldsFor } from '@/lib/fields/store';
import { MAX_FIELD_VALUE } from '@/lib/fields/rules';

export const PUT = withWorkspace(async ({ role, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (role === 'member') return fail(403, 'forbidden');
  const body = await readBody(req, z.object({
    bookingLinkFallback: z.string().trim().max(MAX_FIELD_VALUE).nullable(),
    values: z.record(z.string().max(MAX_FIELD_VALUE, 'Keep each field under 500 characters.')),
  }));
  if (body instanceof Response) return body;
  const known = await knownFieldsFor(ctx.tenantId);
  await db().update(schema.tenantSettings).set({ bookingLinkFallback: body.bookingLinkFallback || null, fields: cleanValues(body.values, known.workspace) })
    .where(eq(schema.tenantSettings.tenantId, ctx.tenantId));
  return json({ ok: true });
});

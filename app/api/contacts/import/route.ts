// POST /api/contacts/import — one batch of up to 500 cleaned rows (the browser sends a file in batches).
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { sourceOf } from '@/lib/contacts/source';
import { importBatch, saveImport } from '@/lib/import/save';
import { audit } from '@/lib/core/audit';

export const maxDuration = 60;

export const POST = withWorkspace(async ({ user, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  if (sourceOf(ctx) !== 'firstword') return fail(409, 'wrong_mode', { problems: ['This workspace’s contacts live in HubSpot. Import them there.'] });
  const body = await readBody(req, importBatch);
  if (body instanceof Response) return body;
  const result = await saveImport(ctx.tenantId, user.email, body);
  await audit(ctx.tenantId, user.id, 'contacts.imported', body.fileName, { rows: body.rows.length, ...result, failed: result.failed.length });
  return json(result);
});

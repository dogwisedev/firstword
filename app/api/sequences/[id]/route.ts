import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { readinessProblems, sequenceInput } from '@/lib/sequences/rules';
import { deleteSequence, folderBelongs, getSequence, saveSequence, senderBelongs, VersionConflictError } from '@/lib/sequences/store';
import { audit } from '@/lib/core/audit';
import { designsBelong } from '@/lib/designs/store';
import { knownFieldsFor } from '@/lib/fields/store';

type P = { params: Promise<{ id: string }> };

export const GET = withWorkspace(async ({ ctx }, _req, { params }: P) => {
  const s = await getSequence(ctx.tenantId, (await params).id);
  return s ? json(s) : fail(404, 'not_found');
});

export const PUT = withWorkspace(async ({ user, role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const { id } = await params;
  const body = await readBody(req, sequenceInput);
  if (body instanceof Response) return body;

  const current = await getSequence(ctx.tenantId, id);
  if (!current) return fail(404, 'not_found');
  // Turning on is when real messages start going out, so it's for owners and admins.
  if (role === 'member' && current.status !== 'draft') return fail(403, 'forbidden', { problems: ['Only owners and admins can change a sequence that’s on, paused or archived.'] });
  if (role === 'member' && body.status !== 'draft') return fail(403, 'forbidden', { problems: ['Only owners and admins can turn sequences on. Ask one to review it and switch it on.'] });
  if (!(await folderBelongs(ctx.tenantId, body.folderId))) return fail(400, 'invalid', { problems: ['That folder no longer exists.'] });
  if (!(await senderBelongs(ctx.tenantId, body.fixedSenderId))) return fail(400, 'invalid', { problems: ['That sender no longer exists.'] });
  // Steps and triggers must already belong to this sequence (or be new, without an id).
  const ownSteps = new Set(current.steps.map(s => s.id));
  if (body.steps.some(s => s.id && !ownSteps.has(s.id))) return fail(400, 'invalid', { problems: ['A step doesn’t belong to this sequence. Reload and try again.'] });

  const designIds = body.steps.filter(s => s.format === 'design').flatMap(s => [s.designId, ...(s.variants ?? []).map(v => v.designId)]).filter((x): x is string => !!x);
  if (!(await designsBelong(ctx.tenantId, designIds))) return fail(400, 'invalid', { problems: ['A chosen design no longer exists. Choose another.'] });

  if (body.status === 'active') {
    const problems = readinessProblems(body, await knownFieldsFor(ctx.tenantId));
    if (body.steps.some(s => s.channel === 'email' && s.format === 'design') && !ctx.settings.postalAddress?.trim())
      problems.push('Add your business postal address in Settings. Marketing emails must include it.');
    if (problems.length) return fail(422, 'not_ready', { problems });
  }
  try {
    const version = await saveSequence(ctx.tenantId, id, body);
    if (current.status !== body.status) await audit(ctx.tenantId, user.id, `sequence.${body.status}`, id);
    return json({ ok: true, sequence: await getSequence(ctx.tenantId, id), version });
  } catch (err) {
    if (err instanceof VersionConflictError) return fail(409, 'version_conflict');
    throw err;
  }
});

export const DELETE = withWorkspace(async ({ user, role, ctx }, req, { params }: P) => {
  const bad = originCheck(req); if (bad) return bad;
  const { id } = await params;
  if (role === 'member') {
    const s = await getSequence(ctx.tenantId, id);
    if (s && s.status !== 'draft') return fail(403, 'forbidden', { problems: ['Only owners and admins can delete a sequence that has been turned on.'] });
  }
  const r = await deleteSequence(ctx.tenantId, id);
  if (r === 'not_found') return fail(404, 'not_found');
  await audit(ctx.tenantId, user.id, `sequence.${r.result}`, id, { stopped: r.stopped });
  return json(r);
});

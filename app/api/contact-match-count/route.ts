import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { countMatches } from '@/lib/integrations/hubspot/properties';
import { HubSpotApiError } from '@/lib/integrations/hubspot/api';
import { HubSpotNotConnectedError } from '@/lib/integrations/hubspot/connection';
import { sequenceInput } from '@/lib/sequences/rules';
import { countFirstword, sourceOf } from '@/lib/contacts/source';

const conditions = sequenceInput.shape.triggers.element.shape.conditions;

export const POST = withWorkspace(async ({ ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ object: z.enum(['contact', 'deal']), conditions }));
  if (body instanceof Response) return body;
  if (sourceOf(ctx) === 'firstword') return json({ count: await countFirstword(ctx.tenantId, body.conditions) });
  try { return json({ count: await countMatches(ctx.tenantId, body.object, body.conditions) }); }
  catch (err) {
    if (err instanceof HubSpotNotConnectedError) return fail(409, err.reason);
    if (err instanceof HubSpotApiError && err.status === 400) return fail(400, 'invalid', { problems: ['HubSpot couldn’t run this search. Check each condition’s value.'] });
    return fail(502, 'hubspot_unavailable');
  }
});

import { withWorkspace } from '@/lib/auth/session';
import { fail, json } from '@/lib/core/api';
import { listProperties } from '@/lib/integrations/hubspot/properties';
import { HubSpotNotConnectedError } from '@/lib/integrations/hubspot/connection';

export const GET = withWorkspace(async ({ ctx }, req) => {
  const object = new URL(req.url).searchParams.get('object');
  if (object !== 'contact' && object !== 'deal') return fail(400, 'invalid', { problems: ['object must be contact or deal'] });
  try {
    return json({ properties: await listProperties(ctx.tenantId, object) });
  } catch (err) {
    if (err instanceof HubSpotNotConnectedError) return fail(409, err.reason);
    console.error('[hubspot] properties failed', err);
    return fail(502, 'hubspot_unavailable');
  }
});

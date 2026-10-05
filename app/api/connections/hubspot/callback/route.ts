// GET /api/connections/hubspot/callback — HubSpot sends the customer back here after install.
import { NextResponse, type NextRequest } from 'next/server';
import { requireWorkspace } from '@/lib/auth/session';
import { appUrl, STATE_COOKIE, STATE_COOKIE_PATH } from '@/lib/integrations/hubspot/config';
import { readState } from '@/lib/integrations/hubspot/oauth';
import { connectHubSpot, HubSpotConnectError } from '@/lib/integrations/hubspot/connection';
import { applyPortalTimezone, syncOwners } from '@/lib/integrations/hubspot/sync';
import { audit } from '@/lib/core/audit';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '@/lib/core/db';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { user, role, ctx } = await requireWorkspace();
  const done = (q: string) => {
    const res = NextResponse.redirect(`${appUrl()}/app?${q}`);
    res.cookies.delete({ name: STATE_COOKIE, path: STATE_COOKIE_PATH });
    return res;
  };

  const p = req.nextUrl.searchParams;
  if (p.get('error')) return done('hubspot_error=denied');

  const state = readState(p.get('state'));
  const cookieNonce = req.cookies.get(STATE_COOKIE)?.value;
  // Same browser, same workspace, same user that started the install, within 10 minutes.
  if (!state || !cookieNonce || state.n !== cookieNonce || state.t !== ctx.tenantId || state.u !== user.id) {
    return done('hubspot_error=expired');
  }
  if (role === 'member') return done('hubspot_error=forbidden');
  const code = p.get('code');
  if (!code) return done('hubspot_error=failed');

  try {
    const { hubId, hubDomain } = await connectHubSpot({ tenantId: ctx.tenantId, userId: user.id, code });
    await audit(ctx.tenantId, user.id, 'hubspot.connected', hubId, { hubDomain });
    await db().update(schema.tenants).set({ contactSource: 'hubspot' }).where(and(eq(schema.tenants.id, ctx.tenantId), isNull(schema.tenants.contactSource)));
  } catch (err) {
    if (err instanceof HubSpotConnectError) return done(`hubspot_error=${err.code}`);
    console.error('[hubspot] connect failed', err);
    return done('hubspot_error=failed');
  }

  // Setup that can be retried later; a failure here shouldn't undo the connection.
  try { await syncOwners(ctx.tenantId); } catch (err) { console.error('[hubspot] owner sync failed', err); }
  try { await applyPortalTimezone(ctx.tenantId); } catch (err) { console.error('[hubspot] timezone sync failed', err); }
  return done('hubspot=connected');
}

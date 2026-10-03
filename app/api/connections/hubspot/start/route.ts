// GET /api/connections/hubspot/start — sends an owner or admin to HubSpot to install the app.
import { NextResponse } from 'next/server';
import { requireWorkspace } from '@/lib/auth/session';
import { appUrl, hubspotConfigured, STATE_COOKIE, STATE_COOKIE_PATH } from '@/lib/integrations/hubspot/config';
import { createState, installUrl } from '@/lib/integrations/hubspot/oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { user, role, ctx } = await requireWorkspace();
  const back = (q: string) => NextResponse.redirect(`${appUrl()}/app?${q}`);
  if (role === 'member') return back('hubspot_error=forbidden');
  if (!hubspotConfigured()) return back('hubspot_error=not_configured');

  const { state, nonce } = createState(ctx.tenantId, user.id);
  const res = NextResponse.redirect(installUrl(state));
  res.cookies.set(STATE_COOKIE, nonce, {
    httpOnly: true, secure: appUrl().startsWith('https://'), sameSite: 'lax', path: STATE_COOKIE_PATH, maxAge: 600,
  });
  return res;
}

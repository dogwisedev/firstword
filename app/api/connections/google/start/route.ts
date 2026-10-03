// GET /api/connections/google/start — the signed-in person connects their own Gmail.
import { NextResponse } from 'next/server';
import { requireWorkspace } from '@/lib/auth/session';
import { appUrl } from '@/lib/integrations/hubspot/config';
import { googleConfigured, GOOGLE_STATE_COOKIE, GOOGLE_STATE_COOKIE_PATH } from '@/lib/integrations/google/config';
import { gmailInstallUrl } from '@/lib/integrations/google/oauth';
import { createState } from '@/lib/integrations/hubspot/oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { user, ctx } = await requireWorkspace();
  if (!googleConfigured()) return NextResponse.redirect(`${appUrl()}/app/senders?gmail_error=not_configured`);
  const { state, nonce } = createState(ctx.tenantId, user.id);
  const res = NextResponse.redirect(gmailInstallUrl(state, user.email));
  res.cookies.set(GOOGLE_STATE_COOKIE, nonce, { httpOnly: true, secure: appUrl().startsWith('https://'), sameSite: 'lax', path: GOOGLE_STATE_COOKIE_PATH, maxAge: 600 });
  return res;
}

// GET /api/connections/google/callback — Google sends people back here after the consent screen.
import { NextResponse, type NextRequest } from 'next/server';
import { requireWorkspace } from '@/lib/auth/session';
import { appUrl } from '@/lib/integrations/hubspot/config';
import { GOOGLE_STATE_COOKIE, GOOGLE_STATE_COOKIE_PATH } from '@/lib/integrations/google/config';
import { readState } from '@/lib/integrations/hubspot/oauth';
import { connectGmail, GmailConnectError } from '@/lib/integrations/google/connection';
import { audit } from '@/lib/core/audit';
import { ensureMemberSender, sourceOf } from '@/lib/contacts/source';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { user, ctx } = await requireWorkspace();
  const done = (q: string) => {
    const res = NextResponse.redirect(`${appUrl()}/app/team?${q}`);
    res.cookies.delete({ name: GOOGLE_STATE_COOKIE, path: GOOGLE_STATE_COOKIE_PATH });
    return res;
  };
  const p = req.nextUrl.searchParams;
  if (p.get('error')) return done('gmail_error=denied');
  const state = readState(p.get('state'));
  const nonce = req.cookies.get(GOOGLE_STATE_COOKIE)?.value;
  if (!state || !nonce || state.n !== nonce || state.t !== ctx.tenantId || state.u !== user.id) return done('gmail_error=expired');
  const code = p.get('code');
  if (!code) return done('gmail_error=failed');
  try {
    if (sourceOf(ctx) === 'firstword') await ensureMemberSender(ctx.tenantId, user);
    const r = await connectGmail({ tenantId: ctx.tenantId, userId: user.id, code });
    await audit(ctx.tenantId, user.id, 'gmail.connected', r.email);
    return done(`gmail=connected${r.linkedSender ? '' : '&unlinked=1'}`);
  } catch (err) {
    if (err instanceof GmailConnectError) return done(`gmail_error=${err.code}`);
    console.error('[gmail] connect failed', err);
    return done('gmail_error=failed');
  }
}

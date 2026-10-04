// POST /api/unsubscribe/:token — the unsubscribe button, and Gmail/Yahoo one-click
// unsubscribe (List-Unsubscribe-Post), which must work with no further confirmation.
import { readToken, unsubscribe } from '@/lib/engine/tracking';

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = readToken(token, 'u');
  if (!p || p.length !== 3) return new Response('This unsubscribe link is invalid.', { status: 400 });
  await unsubscribe(p[0]!, p[1]!, p[2]!);
  const fromPage = (req.headers.get('content-type') ?? '').includes('application/x-www-form-urlencoded') && !(await req.clone().text()).includes('List-Unsubscribe=One-Click');
  return fromPage ? Response.redirect(new URL(`/u/${token}?done=1`, req.url), 303) : new Response('Unsubscribed', { status: 200 });
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return Response.redirect(new URL(`/u/${(await params).token}`, req.url), 302);
}

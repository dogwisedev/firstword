// GET /t/c/:token — a tracked link. Redirects only to the http(s) address that was signed.
import { readToken, recordClick } from '@/lib/engine/tracking';

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const p = readToken((await params).token, 'c');
  if (!p || p.length < 3) return new Response('This link is invalid or has expired.', { status: 404 });
  const [tenantId, messageId, ...rest] = p;
  const url = rest.join('|');   // the address itself may contain "|"
  if (!/^https?:\/\//i.test(url)) return new Response('This link is invalid.', { status: 400 });
  try { await recordClick(tenantId!, messageId!, url); } catch { /* still send them on */ }
  return Response.redirect(url, 302);
}

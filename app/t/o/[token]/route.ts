// GET /t/o/:token — the open pixel. Always returns the image, even for a bad token.
import { readToken, recordOpen } from '@/lib/engine/tracking';

const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const p = readToken((await params).token, 'o');
  if (p?.length === 2) { try { await recordOpen(p[0]!, p[1]!); } catch { /* never break the image */ } }
  return new Response(GIF, { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0' } });
}

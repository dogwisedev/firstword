// POST /api/jobs/tenant-run — one workspace's run. Called by QStash (signed), or by hand
// with the cron secret for testing: curl -X POST -H "Authorization: Bearer $CRON_SECRET" -d '{"tenantId":"…"}'
import { Receiver } from '@upstash/qstash';
import { z } from 'zod';
import { runTenant } from '@/lib/engine/run';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function authorized(req: Request, body: string): Promise<boolean> {
  const sig = req.headers.get('upstash-signature');
  if (sig && process.env.QSTASH_CURRENT_SIGNING_KEY && process.env.QSTASH_NEXT_SIGNING_KEY) {
    const receiver = new Receiver({ currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY });
    try { return await receiver.verify({ signature: sig, body }); } catch { return false; }
  }
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function POST(req: Request) {
  const body = await req.text();
  if (!(await authorized(req, body))) return new Response('Unauthorized', { status: 401 });
  const parsed = z.object({ tenantId: z.string().min(1) }).safeParse(JSON.parse(body || '{}'));
  if (!parsed.success) return Response.json({ error: 'invalid' }, { status: 400 });
  return Response.json(await runTenant(parsed.data.tenantId));
}

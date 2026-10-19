// POST /api/webhooks/quo/:token — Quo calls this when a customer texts one of your numbers.
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '@/lib/core/db';
import { webhookKeyOf, type QuoMeta } from '@/lib/integrations/quo/connection';
import { handleIncomingText, parseIncoming, signatureHeader, verifyQuoSignature } from '@/lib/integrations/quo/webhook';

export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{20,}$/.test(token)) return new Response('Not found', { status: 404 });
  const C = schema.connections;
  const c = (await db().select().from(C).where(and(eq(C.provider, 'quo'), sql`${C.meta}->>'webhookToken' = ${token}`)).limit(1))[0];
  if (!c) return new Response('Not found', { status: 404 });
  const raw = await req.text();
  const sig = signatureHeader(req.headers), key = webhookKeyOf({ tenantId: c.tenantId, id: c.id, meta: c.meta as unknown as QuoMeta });
  if (sig && key && !verifyQuoSignature(sig, raw, key)) return new Response('Bad signature', { status: 401 });
  let event: unknown;
  try { event = JSON.parse(raw); } catch { return new Response('Bad request', { status: 400 }); }
  const incoming = parseIncoming(event);
  if (!incoming) return Response.json({ ok: true, ignored: true });
  const r = await handleIncomingText(c.tenantId, incoming);
  return Response.json({ ok: true, ...r });
}

import Link from 'next/link';
import { and, count, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { getQuo } from '@/lib/integrations/quo/connection';
import { QuoSetup } from '@/components/quo-setup';
import { QuoContactsPanel } from '@/components/quo-contacts';
import { syncStateOf } from '@/lib/integrations/quo/contacts';
import { sourceOf } from '@/lib/contacts/source';

export const metadata = { title: 'Quo' };

export default async function QuoPage() {
  const { role, ctx } = await requireWorkspace();
  const q = await getQuo(ctx.tenantId);
  const senders = await db().select({ id: schema.senders.id, name: schema.senders.name, email: schema.senders.email, quoNumberId: schema.senders.quoNumberId })
    .from(schema.senders).where(eq(schema.senders.tenantId, ctx.tenantId));
  const quoCount = (await db().select({ n: count() }).from(schema.contacts).where(and(eq(schema.contacts.tenantId, ctx.tenantId), eq(schema.contacts.source, 'quo'))))[0]?.n ?? 0;
  return (
    <main className="page">
      <header className="page-head"><div><p><Link href="/app">← Home</Link></p><h1>Quo</h1>
        <p>Texts go out from your team’s Quo numbers, so replies land in Quo like any other conversation. Your Quo contacts can be your customer list too.</p></div></header>
      <QuoSetup canEdit={role !== 'member'}
        connection={q ? { status: q.status, keyLast4: q.meta.keyLast4, webhook: Boolean(q.meta.webhookId), lastError: q.lastError,
          numbers: q.meta.numbers.map(n => ({ id: n.id, number: n.formattedNumber || n.number, name: n.name, usRestricted: n.restrictions?.messaging?.US === 'restricted', users: n.users.map(u => u.email) })) } : null}
        senders={senders.map(s => ({ id: s.id, label: s.name || s.email, email: s.email, quoNumberId: s.quoNumberId }))} />
      {q && <QuoContactsPanel state={syncStateOf(q.meta as unknown as Record<string, unknown>)} canEdit={role !== 'member'} hubspotMode={sourceOf(ctx) === 'hubspot'} quoCount={quoCount} />}
    </main>
  );
}

import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { listContacts } from '@/lib/contacts/store';
import { sourceOf } from '@/lib/contacts/source';
import { ContactsView } from '@/components/contacts';

export const metadata = { title: 'Contacts' };

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { role, ctx } = await requireWorkspace();
  if (sourceOf(ctx) !== 'firstword') return (
    <main className="page"><header className="page-head"><div><h1>Contacts</h1>
      <p>This workspace’s contacts live in HubSpot, so you add and edit them there. Firstword reads them as they change.</p></div></header>
      <p><Link href="/app" className="btn btn-secondary btn-auto">Back to Home</Link></p></main>
  );
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const [{ rows, total }, senders, sequences] = await Promise.all([
    listContacts(ctx.tenantId, sp.q, page),
    db().select({ id: schema.senders.id, name: schema.senders.name, email: schema.senders.email }).from(schema.senders).where(eq(schema.senders.tenantId, ctx.tenantId)),
    db().select({ id: schema.campaigns.id, name: schema.campaigns.name }).from(schema.campaigns).where(and(eq(schema.campaigns.tenantId, ctx.tenantId), eq(schema.campaigns.status, 'active'))),
  ]);
  return <ContactsView q={sp.q ?? ''} page={page} total={total} canDelete={role !== 'member'}
    contacts={rows.map(c => ({ id: c.id, email: c.email, phone: c.phone, firstName: c.firstName, lastName: c.lastName, ownerSenderId: c.ownerSenderId, source: c.source, createdAt: c.createdAt.toISOString() }))}
    senders={senders.map(s => ({ id: s.id, label: s.name || s.email }))} sequences={sequences} />;
}

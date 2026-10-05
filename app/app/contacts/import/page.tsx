import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { sourceOf } from '@/lib/contacts/source';
import { ImportWizard } from '@/components/import-wizard';

export const metadata = { title: 'Import contacts' };

export default async function ImportPage() {
  const { ctx } = await requireWorkspace();
  if (sourceOf(ctx) !== 'firstword') return (
    <main className="page"><h1>Import contacts</h1><p>This workspace’s contacts live in HubSpot, so import them there.</p>
      <p><Link className="btn btn-secondary btn-auto" href="/app">Back to Home</Link></p></main>
  );
  const sequences = await db().select({ id: schema.campaigns.id, name: schema.campaigns.name }).from(schema.campaigns)
    .where(and(eq(schema.campaigns.tenantId, ctx.tenantId), eq(schema.campaigns.status, 'active')));
  return <ImportWizard sequences={sequences} />;
}

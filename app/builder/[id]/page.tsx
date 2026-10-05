import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { getDesign } from '@/lib/designs/store';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { Builder } from '@/components/designs/builder';
import { listFieldDefs } from '@/lib/fields/store';
import { sourceOf } from '@/lib/contacts/source';

export const metadata = { title: 'Design' };

export default async function BuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireWorkspace();
  const [design, hubspot, defs] = await Promise.all([getDesign(ctx.tenantId, (await params).id), getHubSpotConnection(ctx.tenantId), listFieldDefs(ctx.tenantId)]);
  if (!design) notFound();
  return <Builder key={design.id} hubspotConnected={sourceOf(ctx) === 'firstword' || hubspot?.status === 'active'} fieldDefs={defs.map(({ scope, key, label }) => ({ scope, key, label }))}
    initial={{ id: design.id, name: design.name, html: design.html, project: design.project, version: design.version }} />;
}

import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { getDesign } from '@/lib/designs/store';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { Builder } from '@/components/designs/builder';

export const metadata = { title: 'Design' };

export default async function BuilderPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireWorkspace();
  const [design, hubspot] = await Promise.all([getDesign(ctx.tenantId, (await params).id), getHubSpotConnection(ctx.tenantId)]);
  if (!design) notFound();
  return <Builder key={design.id} hubspotConnected={hubspot?.status === 'active'}
    initial={{ id: design.id, name: design.name, html: design.html, project: design.project, version: design.version }} />;
}

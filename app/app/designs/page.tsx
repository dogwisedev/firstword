import { requireWorkspace } from '@/lib/auth/session';
import { listDesigns } from '@/lib/designs/store';
import { DesignLibrary } from '@/components/designs/library';

export const metadata = { title: 'Designs' };

export default async function DesignsPage() {
  const { ctx } = await requireWorkspace();
  const designs = await listDesigns(ctx.tenantId);
  return <DesignLibrary designs={designs.map(d => ({ ...d, updatedAt: d.updatedAt.toISOString() }))} />;
}

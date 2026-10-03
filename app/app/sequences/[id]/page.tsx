import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { getSequence, listSenders, listSequences } from '@/lib/sequences/store';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { SequenceEditor } from '@/components/editor/sequence-editor';

export const metadata = { title: 'Sequence' };

export default async function SequencePage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireWorkspace();
  const { id } = await params;
  const [seq, senders, { folders }, hubspot] = await Promise.all([
    getSequence(ctx.tenantId, id), listSenders(ctx.tenantId), listSequences(ctx.tenantId), getHubSpotConnection(ctx.tenantId),
  ]);
  if (!seq) notFound();
  return (
    <SequenceEditor
      key={seq.id}
      initial={seq}
      senders={senders}
      folders={folders.map(f => ({ id: f.id, name: f.name }))}
      hubspotConnected={hubspot?.status === 'active'}
      workspace={{ sendStartMins: ctx.settings.sendStartMins, sendEndMins: ctx.settings.sendEndMins, sendDays: ctx.settings.sendDays, timezone: ctx.settings.defaultTimezone }}
    />
  );
}

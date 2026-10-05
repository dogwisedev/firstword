import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { getSequence, listSenders, listSequences } from '@/lib/sequences/store';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { SequenceEditor } from '@/components/editor/sequence-editor';
import { listFieldDefs } from '@/lib/fields/store';
import { sourceOf } from '@/lib/contacts/source';

export const metadata = { title: 'Sequence' };

export default async function SequencePage({ params }: { params: Promise<{ id: string }> }) {
  const { role, ctx } = await requireWorkspace();
  const { id } = await params;
  const [seq, senders, { folders }, hubspot, fieldDefs] = await Promise.all([
    getSequence(ctx.tenantId, id), listSenders(ctx.tenantId), listSequences(ctx.tenantId), getHubSpotConnection(ctx.tenantId), listFieldDefs(ctx.tenantId),
  ]);
  if (!seq) notFound();
  return (
    <SequenceEditor
      key={seq.id}
      initial={seq}
      senders={senders}
      folders={folders.map(f => ({ id: f.id, name: f.name }))}
      hubspotConnected={sourceOf(ctx) === 'firstword' || hubspot?.status === 'active'}
      mode={sourceOf(ctx) ?? 'hubspot'}
      role={role}
      fieldDefs={fieldDefs.filter(d => d.scope !== 'contact').map(({ scope, key, label }) => ({ scope: scope as 'sender' | 'workspace', key, label }))}
      workspace={{ sendStartMins: ctx.settings.sendStartMins, sendEndMins: ctx.settings.sendEndMins, sendDays: ctx.settings.sendDays, timezone: ctx.settings.defaultTimezone }}
    />
  );
}

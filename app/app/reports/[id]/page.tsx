import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { getSequence } from '@/lib/sequences/store';
import { byStep, toRange } from '@/lib/reports/queries';
import { SectionTabs, ACTIVITY_TABS } from '@/components/section-tabs';
import { RangeTabs, num, pct } from '@/components/reports/bits';

export const metadata = { title: 'Sequence report' };
const KIND = (s: { channel: string; format: string }) => (s.channel === 'sms' ? 'Text' : s.format === 'design' ? 'Marketing email' : 'Email');

export default async function SequenceReport({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireWorkspace();
  const { id } = await params;
  const days = toRange((await searchParams).days);
  const seq = await getSequence(ctx.tenantId, id);
  if (!seq) notFound();
  const steps = await byStep(ctx.tenantId, id, ctx.settings.defaultTimezone, days);
  return (
    <main className="page page-wide">
      <SectionTabs items={ACTIVITY_TABS} />
      <header className="page-head">
        <div><p><Link href={`/app/reports?days=${days}`}>← Reports</Link></p><h1>{seq.name}</h1><p><Link href={`/app/sequences/${id}`}>Open the sequence</Link></p></div>
        <RangeTabs days={days} base={`/app/reports/${id}`} />
      </header>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Step</th><th>Sent</th><th>Opened</th><th>Clicked</th><th>Replied</th></tr></thead>
        <tbody>{steps.flatMap(s => [
          <tr key={s.id}>
            <td><strong>{s.position}. {KIND(s)}</strong>{s.subject && <div className="hint">{s.subject}</div>}</td>
            <td>{num(s.sent)}</td>
            <td>{s.channel === 'sms' ? '—' : pct(s.opened, s.emailSent)}</td><td>{s.channel === 'sms' ? '—' : pct(s.clicked, s.emailSent)}</td>
            <td>{pct(s.replied, s.sent)}</td>
          </tr>,
          ...(s.variants.length > 1 || s.testing ? s.variants.map(v => (
            <tr key={`${s.id}-${v.variant}`} className="row-sub">
              <td>Version {v.variant}</td><td>{num(v.sent)}</td>
              <td>{s.channel === 'sms' ? '—' : pct(v.opened, v.emailSent)}</td><td>{s.channel === 'sms' ? '—' : pct(v.clicked, v.emailSent)}</td>
              <td>{pct(v.replied, v.sent)}</td>
            </tr>)) : []),
        ])}</tbody>
      </table></div>
    </main>
  );
}

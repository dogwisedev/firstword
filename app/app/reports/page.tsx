import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { bySequence, daily, overview, toRange } from '@/lib/reports/queries';
import { SectionTabs, ACTIVITY_TABS } from '@/components/section-tabs';
import { DailyChart, RangeTabs, Stat, num, pct } from '@/components/reports/bits';

const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export const metadata = { title: 'Reports' };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireWorkspace();
  const days = toRange((await searchParams).days);
  const tz = ctx.settings.defaultTimezone;
  const [o, d, seqs] = await Promise.all([overview(ctx.tenantId, tz, days), daily(ctx.tenantId, tz, days), bySequence(ctx.tenantId, tz, days)]);
  return (
    <main className="page page-wide">
      <SectionTabs items={ACTIVITY_TABS} />
      <header className="page-head">
        <div><h1>Reports</h1><p>Rates are out of messages sent in the period. Opens only count emails, and some email apps open emails automatically, so treat open rates as a rough guide.</p></div>
        <RangeTabs days={days} base="/app/reports" />
      </header>
      <section className="stats">
        <Stat label="Enrolled" value={num(o.enrolled)} />
        <Stat label="Sent" value={num(o.sent)} />
        <Stat label="Opened" value={pct(o.opened, o.emailSent)} sub={plural(o.opened, 'email')} />
        <Stat label="Clicked" value={pct(o.clicked, o.emailSent)} sub={plural(o.clicked, 'email')} />
        <Stat label="Replied" value={pct(o.replied, o.sent)} sub={plural(o.replied, 'reply', 'replies')} />
        <Stat label="Unsubscribed" value={num(o.unsubscribed)} />
      </section>
      <section className="card"><h2>Messages per day</h2><DailyChart data={d} tz={tz} /></section>
      <section className="card">
        <h2>By sequence</h2>
        {seqs.length === 0 ? <p className="hint">No sequences yet.</p> : (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Sequence</th><th>In it now</th><th>Enrolled</th><th>Sent</th><th>Opened</th><th>Clicked</th><th>Replied</th><th>Unsubscribed</th></tr></thead>
            <tbody>{seqs.map(s => (
              <tr key={s.id}>
                <td><Link href={`/app/reports/${s.id}?days=${days}`}>{s.name}</Link>{s.status !== 'active' && <span className="hint"> ({s.status})</span>}</td>
                <td>{num(s.active)}</td><td>{num(s.enrolled)}</td><td>{num(s.sent)}</td>
                <td>{pct(s.opened, s.emailSent)}</td><td>{pct(s.clicked, s.emailSent)}</td><td>{pct(s.replied, s.sent)}</td><td>{num(s.unsubscribed)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </section>
    </main>
  );
}

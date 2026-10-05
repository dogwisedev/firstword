import Link from 'next/link';
import { metrics } from '@/lib/backstage/queries';

const num = (n: number) => n.toLocaleString('en-US');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export default async function Overview({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const m = await metrics();
  const total = Object.values(m.status).reduce((a, b) => a + b, 0);
  const f = m.funnel;
  const steps = [['Workspaces', f.workspaces], ['HubSpot connected', f.hubspot], ['Gmail connected', f.gmail], ['Sequence turned on', f.turnedOn], ['First message sent', f.sent]] as const;
  const max = Math.max(1, ...m.signups.map(s => s.n));
  return (
    <main className="page page-wide">
      <header className="page-head"><div><h1>Overview</h1><p>Payments, MRR and invoices appear here once Stripe is connected.</p></div></header>
      <section className="stats">
        <div className="stat"><span className="stat-label">Accounts</span><strong className="stat-value">{num(total)}</strong><span className="hint">{num(m.newAccounts.d7)} new this week, {num(m.newAccounts.d30)} in 30 days</span></div>
        <div className="stat"><span className="stat-label">Trialing</span><strong className="stat-value">{num(m.status.trialing ?? 0)}</strong></div>
        <div className="stat"><span className="stat-label">Active</span><strong className="stat-value">{num(m.status.active ?? 0)}</strong></div>
        <div className="stat"><span className="stat-label">Past due</span><strong className="stat-value">{num(m.status.past_due ?? 0)}</strong></div>
        <div className="stat"><span className="stat-label">Suspended</span><strong className="stat-value">{num(m.status.suspended ?? 0)}</strong></div>
        <div className="stat"><span className="stat-label">Free (comped)</span><strong className="stat-value">{num(m.plans.free ?? 0)}</strong></div>
      </section>
      <section className="stats">
        <div className="stat"><span className="stat-label">Sent, 24 hours</span><strong className="stat-value">{num(m.volume.d1)}</strong></div>
        <div className="stat"><span className="stat-label">Sent, 7 days</span><strong className="stat-value">{num(m.volume.d7)}</strong></div>
        <div className="stat"><span className="stat-label">Sent, 30 days</span><strong className="stat-value">{num(m.volume.d30)}</strong></div>
        <div className="stat"><span className="stat-label">Reply rate, 30 days</span><strong className="stat-value">{pct(m.volume.replied30, m.volume.d30)}</strong></div>
        <div className="stat"><span className="stat-label">Unsubscribes, 30 days</span><strong className="stat-value">{num(m.volume.unsub30)}</strong></div>
        <div className="stat"><span className="stat-label">Connections broken</span><strong className="stat-value">{num(m.failingConnections)}</strong></div>
      </section>
      <section className="card">
        <h2>Activation</h2><p className="hint">Where new workspaces get to. The biggest drop is where to help next.</p>
        <div className="funnel">{steps.map(([label, v], i) => (
          <div key={label} className="funnel-row"><span>{label}</span>
            <div className="funnel-bar"><div style={{ width: `${f.workspaces ? (v / f.workspaces) * 100 : 0}%` }} /></div>
            <strong>{num(v)}</strong><span className="hint">{i ? pct(v, steps[i - 1]![1]) : ''}</span></div>
        ))}</div>
      </section>
      <section className="card">
        <h2>Sign-ups, last 30 days</h2>
        {m.signups.length === 0 ? <p className="hint">None yet.</p> : <div className="spark">{m.signups.map(s => (
          <div key={s.day} title={`${s.day}: ${s.n}`} style={{ height: `${(s.n / max) * 100}%` }} />))}</div>}
      </section>
      <section className="card">
        <h2>Busiest accounts, 7 days</h2>
        {m.top.length === 0 ? <p className="hint">Nothing sent yet.</p> : <div className="table-wrap"><table className="table">
          <thead><tr><th>Account</th><th>Sent</th><th>Unsubscribes</th><th /></tr></thead>
          <tbody>{m.top.map(t => <tr key={t.id}><td><Link href={`/backstage/${key}/accounts/${t.id}`}>{t.name}</Link></td><td>{num(t.sent)}</td><td>{num(t.unsub)} ({pct(t.unsub, t.sent)})</td>
            <td>{t.flag && <span className="badge badge-bad">High unsubscribes</span>}</td></tr>)}</tbody></table></div>}
      </section>
    </main>
  );
}

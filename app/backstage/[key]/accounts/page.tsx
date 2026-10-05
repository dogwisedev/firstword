import Link from 'next/link';
import { accounts } from '@/lib/backstage/queries';

const STATUS: Record<string, string> = { trialing: 'badge badge-paused', active: 'badge badge-active', past_due: 'badge badge-bad', suspended: 'badge badge-bad', cancelled: 'badge' };

export default async function Accounts({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ key }, { q }] = await Promise.all([params, searchParams]);
  const rows = await accounts(q);
  const when = (d: Date | string | null) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) : '—');
  return (
    <main className="page page-wide">
      <header className="page-head"><div><h1>Accounts</h1><p>{q ? `${rows.length} matching “${q}”` : `Newest first, up to 100. Search by business, any member’s email, or HubSpot portal ID.`}</p></div></header>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Account</th><th>Status</th><th>Plan</th><th>People</th><th>HubSpot</th><th>Gmail</th><th>Sent, 7d</th><th>Last send</th><th>Created</th></tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.id}>
            <td><Link href={`/backstage/${key}/accounts/${r.id}`}>{r.name}</Link>{(r.features as Record<string, boolean>)?.sendingPaused && <div className="hint text-error">Sending paused</div>}</td>
            <td><span className={STATUS[r.status] ?? 'badge'}>{r.status.replace('_', ' ')}</span></td>
            <td>{r.plan}</td><td>{r.members}</td>
            <td>{r.hubspot ? (r.hubspot === 'active' ? r.portal : <span className="text-error">{r.hubspot.replace('_', ' ')}</span>) : <span className="hint">—</span>}</td>
            <td>{r.mailboxes}</td><td>{r.sent7}</td><td>{when(r.lastSent)}</td><td>{when(r.createdAt)}</td>
          </tr>))}</tbody>
      </table></div>
    </main>
  );
}

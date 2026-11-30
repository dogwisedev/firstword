import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { activity, EVENT_TYPES } from '@/lib/reports/queries';
import { listSequences } from '@/lib/sequences/store';
import { SectionTabs, ACTIVITY_TABS } from '@/components/section-tabs';

export const metadata = { title: 'Activity' };
const LABEL: Record<string, string> = { enrolled: 'Enrolled', sent: 'Sent', opened: 'Opened', clicked: 'Clicked', replied: 'Replied', unsubscribed: 'Unsubscribed',
  stopped: 'Stopped', completed: 'Finished', failed: 'Failed', skipped: 'Skipped' };
const TONE: Record<string, string> = { replied: 'badge badge-active', clicked: 'badge badge-active', failed: 'badge badge-bad', unsubscribed: 'badge badge-paused', skipped: 'badge badge-paused' };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { ctx } = await requireWorkspace();
  const sp = await searchParams;
  const [{ events, more }, { sequences }] = await Promise.all([
    activity(ctx.tenantId, { campaignId: sp.seq || undefined, type: sp.type || undefined, before: sp.before ? Number(sp.before) : undefined }),
    listSequences(ctx.tenantId),
  ]);
  const tz = ctx.settings.defaultTimezone, portal = ctx.tenant.hubspotPortalId;
  const time = (d: Date) => d.toLocaleString('en-US', { timeZone: tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const q = (extra: Record<string, string>) => `/app/activity?${new URLSearchParams({ ...(sp.seq ? { seq: sp.seq } : {}), ...(sp.type ? { type: sp.type } : {}), ...extra })}`;
  return (
    <main className="page page-wide">
      <SectionTabs items={ACTIVITY_TABS} />
      <header className="page-head"><div><h1>Activity</h1><p>Everything that happened in your sequences, newest first. Times in {tz.replace(/_/g, ' ')}.</p></div></header>
      <form className="row-inline filters" method="get">
        <select name="seq" className="input input-sm" defaultValue={sp.seq ?? ''} aria-label="Sequence">
          <option value="">All sequences</option>{sequences.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select name="type" className="input input-sm" defaultValue={sp.type ?? ''} aria-label="Event">
          <option value="">Everything</option>{EVENT_TYPES.map(t => <option key={t} value={t}>{LABEL[t]}</option>)}
        </select>
        <button className="btn btn-secondary btn-sm btn-auto">Filter</button>
        {(sp.seq || sp.type) && <Link href="/app/activity" className="btn btn-quiet">Clear</Link>}
      </form>
      {events.length === 0 ? <div className="empty"><h2>Nothing yet</h2><p>Activity appears here as soon as a sequence enrolls or sends to someone.</p></div> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>When</th><th>What</th><th>Contact</th><th>Details</th><th>Sequence</th></tr></thead>
          <tbody>{events.map(e => (
            <tr key={e.id}>
              <td className="nowrap">{time(e.at)}</td>
              <td><span className={TONE[e.type] ?? 'badge'}>{LABEL[e.type]}</span></td>
              <td>{e.contactName || e.contactAddress ? <>{e.contactName ?? e.contactAddress}{e.contactName && e.contactAddress ? <div className="hint">{e.contactAddress}</div> : null}</>
                : e.contactId ? (portal ? <a href={`https://app.hubspot.com/contacts/${portal}/record/0-1/${e.contactId}`} target="_blank" rel="noopener">{e.contactId}</a> : e.contactId) : ''}</td>
              <td className="detail">{e.detail}</td>
              <td>{e.campaignId ? <Link href={`/app/sequences/${e.campaignId}`}>{e.campaign}</Link> : ''}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {more && <p><Link className="btn btn-secondary btn-auto" href={q({ before: String(events[events.length - 1]!.id) })}>Older</Link></p>}
    </main>
  );
}

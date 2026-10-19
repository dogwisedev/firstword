'use client';
import { useCallback, useEffect, useState } from 'react';

type Row = {
  id: string; contactId: string; dealId: string | null; status: 'active' | 'paused' | 'completed' | 'stopped' | 'failed'; step: number;
  nextSendAt: string | null; enrolledAt: string; endedAt: string | null; endReason: string | null; lastError: string | null;
  sent: number; texts: number; opened: number; clicked: number; email: string | null; name: string | null;
};
const LABEL = { active: 'In sequence', paused: 'Paused', completed: 'Finished', stopped: 'Stopped', failed: 'Failed' } as const;
const BADGE = { active: 'badge badge-active', paused: 'badge badge-paused', completed: 'badge', stopped: 'badge', failed: 'badge badge-bad' } as const;
const when = (s: string | null) => (s ? new Date(s).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

export function ContactsTab({ sequenceId, stepCount }: { sequenceId: string; stepCount: number }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [portal, setPortal] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await fetch(`/api/sequences/${sequenceId}/contacts`);
    if (r.ok) { const d = await r.json(); setRows(d.contacts); setPortal(d.portalId); }
  }, [sequenceId]);
  useEffect(() => { load(); }, [load]);

  async function stop(row: Row) {
    if (!confirm('Stop the sequence for this contact? They won’t get any more steps.')) return;
    await fetch(`/api/enrollments/${row.id}/stop`, { method: 'POST' });
    load();
  }

  if (!rows) return <p className="hint">Loading contacts…</p>;
  if (!rows.length) return <div className="empty"><h2>Nobody in this sequence yet</h2><p>Contacts join when they match a start trigger, within 5 minutes of the sequence being on.</p></div>;
  const active = rows.filter(r => r.status === 'active').length;
  return (
    <div className="steps">
      <p className="hint">{active} in the sequence now, {rows.length - active} finished or stopped. Updates every 5 minutes. <button type="button" className="btn btn-quiet" onClick={load}>Refresh</button></p>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Contact</th><th>Status</th><th>Step</th><th>Next or ended</th><th>Messages</th><th></th></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td>{portal
                  ? <a href={`https://app.hubspot.com/contacts/${portal}/record/0-1/${r.contactId}`} target="_blank" rel="noopener">{r.email ?? `Contact ${r.contactId}`}</a>
                  : r.name ? <><strong>{r.name}</strong>{r.email && <div className="hint">{r.email}</div>}</> : r.email ?? 'Contact'}</td>
                <td><span className={BADGE[r.status]}>{LABEL[r.status]}</span></td>
                <td>{r.status === 'completed' ? stepCount : Math.min(r.step, stepCount)} of {stepCount}</td>
                <td>
                  {r.status === 'active' ? when(r.nextSendAt) : <>{when(r.endedAt)}{r.endReason && <div className="hint">{r.endReason}</div>}</>}
                  {r.status === 'active' && r.lastError && <div className="hint text-error">{r.lastError}</div>}
                </td>
                <td>{r.sent || r.texts ? [
                    r.sent ? `${r.sent} ${r.sent === 1 ? 'email' : 'emails'} sent, ${r.opened} opened, ${r.clicked} clicked` : null,
                    r.texts ? `${r.texts} ${r.texts === 1 ? 'text' : 'texts'} sent` : null,
                  ].filter(Boolean).join(' · ') : <span className="hint">None yet</span>}</td>
                <td>{r.status === 'active' && <button type="button" className="btn btn-quiet" onClick={() => stop(r)}>Stop</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">Opens are approximate: some email apps load images automatically, and some block them.</p>
    </div>
  );
}

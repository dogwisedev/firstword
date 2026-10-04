'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Fragment } from 'react';
import { SenderProfile } from './sender-profile';

type Sender = { id: string; name: string | null; email: string; active: boolean; bookingLink: string | null; fields: Record<string, string> };
type Mailbox = { id: string; email: string; status: 'active' | 'needs_reauth' | 'revoked'; userId: string | null; lastError: string | null };

export function SendersView({ me, canManage, googleReady, notice, senders, mailboxes, senderFields }: {
  me: { id: string; email: string }; canManage: boolean; googleReady: boolean;
  notice: { kind: 'info' | 'error'; text: string } | null; senders: Sender[]; mailboxes: Mailbox[]; senderFields: { key: string; label: string }[];
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const router = useRouter();
  const [msg, setMsg] = useState(notice);
  const [busy, setBusy] = useState<string | null>(null);
  const byEmail = new Map(mailboxes.map(m => [m.email, m]));
  const mine = mailboxes.find(m => m.userId === me.id);
  const orphans = mailboxes.filter(m => !senders.some(s => s.email === m.email));

  async function test(m: Mailbox) {
    setBusy(m.id);
    const r = await fetch(`/api/connections/google/${m.id}/test`, { method: 'POST' });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    setMsg(r.ok ? { kind: 'info', text: `Test sent to ${d.to}. Check your inbox.` } : { kind: 'error', text: d.problems?.[0] ?? 'The test didn’t send. Try again.' });
    router.refresh();
  }
  async function disconnect(m: Mailbox) {
    if (!confirm(`Disconnect ${m.email}? Sequences stop sending from it until it’s connected again.`)) return;
    setBusy(m.id);
    await fetch(`/api/connections/google/${m.id}`, { method: 'DELETE' });
    setBusy(null); router.refresh();
  }

  const mailboxCell = (m: Mailbox | undefined, isMe: boolean) => {
    if (!m) return isMe && googleReady
      ? <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/google/start">Connect Gmail</a>
      : <span className="hint">{isMe ? 'Not connected' : 'Not connected. They connect it when they log in.'}</span>;
    const own = m.userId === me.id;
    return (
      <div className="row-inline">
        {m.status === 'active' ? <span className="badge badge-active">Connected</span> : <span className="badge badge-bad">Needs reconnecting</span>}
        {own && m.status === 'active' && <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={busy === m.id} onClick={() => test(m)}>{busy === m.id ? 'Sending…' : 'Send test email'}</button>}
        {own && m.status !== 'active' && <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/google/start">Reconnect</a>}
        {(own || canManage) && <button type="button" className="btn btn-quiet" disabled={busy === m.id} onClick={() => disconnect(m)}>Disconnect</button>}
      </div>
    );
  };

  return (
    <main className="page page-wide">
      <header className="page-head">
        <div><h1>Senders</h1><p>Your HubSpot users. Sequences send email from each person’s own Gmail, so replies go straight to them.</p></div>
      </header>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}

      {!mine && googleReady && (
        <div className="card">
          <h2>Connect your Gmail</h2>
          <p>Firstword asks Google for one permission: to send email as you. It can’t read your inbox.</p>
          <p className="hint">Google will say it hasn’t verified Firstword yet. Click <strong>Advanced</strong>, then <strong>Go to Firstword</strong>, to continue.</p>
          <a className="btn btn-primary btn-auto" href="/api/connections/google/start">Connect Gmail</a>
        </div>
      )}

      <div className="card">
        <h2>So replies stop sequences</h2>
        <p>Firstword spots email replies through HubSpot. Each sender needs their inbox connected to HubSpot (in HubSpot: <strong>Settings → General → Email → Connect personal email</strong>). Without it, a sequence keeps going after someone replies. Firstword can’t check this setting for you.</p>
      </div>

      {senders.length === 0 ? (
        <div className="empty"><h2>No senders yet</h2><p>Connect HubSpot on the Home page. Your HubSpot users appear here as senders.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Name</th><th>Email</th><th>Gmail</th><th>Profile</th></tr></thead>
            <tbody>
              {senders.filter(s => s.active).map(s => {
                const canEdit = canManage || s.email === me.email;
                const filled = [s.bookingLink, ...senderFields.map(f => s.fields[f.key])].filter(Boolean).length;
                return (
                  <Fragment key={s.id}>
                    <tr>
                      <td>{s.name ?? '—'}{s.email === me.email && <span className="hint"> (you)</span>}</td>
                      <td>{s.email}</td>
                      <td>{mailboxCell(byEmail.get(s.email), s.email === me.email)}</td>
                      <td>{canEdit ? <button type="button" className="btn btn-quiet" onClick={() => setEditing(editing === s.id ? null : s.id)}>
                        {s.bookingLink ? 'Edit profile' : 'Add booking link'}</button> : <span className="hint">{filled ? `${filled} filled in` : 'Not filled in'}</span>}</td>
                    </tr>
                    {editing === s.id && <tr className="row-sub"><td colSpan={4}>
                      <SenderProfile id={s.id} bookingLink={s.bookingLink} fields={s.fields} defs={senderFields} onDone={() => setEditing(null)} />
                    </td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {orphans.length > 0 && (
        <div className="card">
          <h2>Mailboxes not matched to a HubSpot user</h2>
          <p className="hint">Sequences only send from a mailbox whose address matches a HubSpot user.</p>
          {orphans.map(m => <div key={m.id} className="row-inline"><strong>{m.email}</strong>{mailboxCell(m, m.userId === me.id)}</div>)}
        </div>
      )}
    </main>
  );
}

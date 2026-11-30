'use client';
// Team: one list of your people: role, Gmail and booking link together.
import { Fragment, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SenderProfile } from './sender-profile';

type Role = 'owner' | 'admin' | 'member';
type Mailbox = { id: string; status: 'active' | 'needs_reauth' | 'revoked'; userId: string | null; provider?: 'google' | 'smtp' | string };
export type Person = {
  email: string; name: string | null; inHubSpot: boolean;
  memberId?: string; userId?: string; role?: string; joinedAt?: string;
  senderId?: string; bookingLink?: string | null; fields?: Record<string, string>; mailbox?: Mailbox;
};
type Invite = { id: string; email: string; role: string | null; expiresAt: string };
const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};
const date = (s: string) => new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

export function PeopleView({ me, myRole, googleReady, notice, appUrl, people, orphans, invites, senderFields, mode = 'hubspot' }: {
  me: { id: string; email: string }; myRole: Role; googleReady: boolean; notice: { kind: 'info' | 'error'; text: string } | null;
  appUrl: string; people: Person[]; orphans: (Mailbox & { email: string })[]; invites: Invite[]; senderFields: { key: string; label: string }[];
  mode?: 'hubspot' | 'firstword';
}) {
  const hub = mode === 'hubspot';
  const router = useRouter();
  const [msg, setMsg] = useState(notice);
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const admin = myRole !== 'member';
  const invited = new Set(invites.map(i => i.email.toLowerCase()));
  const mine = people.find(p => p.email === me.email);
  const show = (ok: boolean, data: { problems?: string[] }, good: string) => { setMsg(ok ? { kind: 'info', text: good } : { kind: 'error', text: data.problems?.[0] ?? 'Something went wrong. Try again.' }); if (ok) router.refresh(); };

  async function invite(email: string, role = 'member') {
    setBusy(email); const { ok, data } = await call('/api/team/invite', 'POST', { email, role }); setBusy(null);
    show(ok, data, `Invitation sent to ${email}.`);
    return ok;
  }
  async function inviteForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (await invite(String(f.get('email') ?? '').trim(), String(f.get('role')))) e.currentTarget.reset();
  }
  async function test(m: Mailbox) {
    setBusy(m.id); const { ok, data } = await call(`/api/connections/google/${m.id}/test`, 'POST'); setBusy(null);
    show(ok, data, `Test sent to ${data.to}. Check your inbox.`);
  }
  async function disconnect(m: Mailbox, email: string) {
    if (!confirm(`Disconnect Gmail for ${email}? Sequences stop sending from it until it’s connected again.`)) return;
    const { ok, data } = await call(`/api/connections/google/${m.id}`, 'DELETE'); show(ok, data, 'Gmail disconnected.');
  }
  async function remove(p: Person) {
    const self = p.userId === me.id;
    if (!confirm(self ? 'Leave this workspace? You’ll lose access straight away.' : `Remove ${p.email}? They lose access straight away, and their Gmail is disconnected from this workspace.`)) return;
    const { ok, data } = await call(`/api/team/members/${p.memberId}`, 'DELETE');
    if (ok && self) { location.href = '/onboarding'; return; }
    show(ok, data, `${p.email} was removed.`);
  }
  const canRemove = (p: Person) => p.memberId && p.role !== 'owner' && (p.userId === me.id || myRole === 'owner' || (myRole === 'admin' && p.role === 'member'));

  const gmailCell = (p: Person) => {
    const m = p.mailbox, isMe = p.email === me.email;
    // Your own Gmail can always be connected; for others it needs them to be a sender first.
    if (!p.senderId && !m && !isMe) return <span className="hint">—</span>;
    if (!m) return isMe ? <span className="row-inline">{googleReady && <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/google/start">Connect Gmail</a>}<a className="btn btn-quiet" href="/app/connections/email">Other email</a></span>
      : <span className="hint">{p.userId ? 'Not connected yet' : 'Connects after joining'}</span>;
    const own = m.userId === me.id;
    return (
      <span className="row-inline">
        {m.status === 'active' ? <span className="badge badge-active">Connected</span> : <span className="badge badge-bad">Reconnect</span>}
        {m.provider === 'smtp' && <span className="hint">your provider</span>}
        {(own || admin) && m.status === 'active' && <button type="button" className="btn btn-quiet" disabled={busy === m.id} onClick={() => test(m)}>{busy === m.id ? 'Sending…' : 'Test'}</button>}
        {own && m.status !== 'active' && <a className="btn btn-primary btn-sm btn-auto" href={m.provider === 'smtp' ? '/app/connections/email' : '/api/connections/google/start'}>Reconnect</a>}
        {(own || admin) && <button type="button" className="btn btn-quiet" onClick={() => disconnect(m, p.email)}>Disconnect</button>}
      </span>
    );
  };

  return (
    <main className="page page-wide">
      <header className="page-head"><div><h1>Team</h1>
        <p>{hub ? 'Your people and your HubSpot users in one list.' : 'Your people.'} Each person sends from their own mailbox, so replies come straight back to them.</p></div></header>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}

      {mine && !mine.mailbox && googleReady && (
        <div className="card callout">
          <div><h2>Connect your Gmail</h2><p>Firstword only asks Google for permission to send email as you. It can’t read your inbox. If Google says it hasn’t verified Firstword yet, click <strong>Advanced</strong>, then <strong>Go to Firstword</strong>.</p></div>
          <div className="row-inline"><a className="btn btn-primary btn-auto" href="/api/connections/google/start">Connect Gmail</a><a className="btn btn-quiet" href="/app/connections/email">Not on Gmail? Connect another email</a></div>
        </div>
      )}

      {admin && (
        <form className="card invite-form" onSubmit={inviteForm}>
          <h2>Invite someone</h2>
          <div className="row-inline">
            <input className="input" name="email" type="email" required placeholder="name@company.com" aria-label="Email address" style={{ flex: '1 1 16rem', width: 'auto' }} />
            <select className="input input-sm" name="role" defaultValue="member" aria-label="Role" style={{ height: '2.875rem' }}>
              <option value="member">Member</option>{myRole === 'owner' && <option value="admin">Admin</option>}
            </select>
            <button className="btn btn-primary btn-auto" disabled={!!busy}>Send invitation</button>
          </div>
          <p className="hint">Members build sequences and send from their own mailbox. Admins can also turn sequences on and manage connections, settings and people.</p>
        </form>
      )}

      <div className="table-wrap"><table className="table people">
        <thead><tr><th>Person</th><th>Role</th><th>Email</th><th>Booking link</th><th /></tr></thead>
        <tbody>{people.map(p => {
          const canEditProfile = p.senderId && (admin || p.email === me.email);
          return (
            <Fragment key={p.email}>
              <tr>
                <td><strong>{p.name ?? p.email}</strong>{p.email === me.email && <span className="hint"> (you)</span>}
                  {p.name && <div className="hint">{p.email}</div>}
                  {!p.userId && <div className="hint">In HubSpot, not in Firstword yet</div>}
                  {hub && p.userId && !p.senderId && <div className="hint">Not a HubSpot user, so sequences can’t send as them</div>}</td>
                <td>{p.memberId ? (myRole === 'owner' && p.role !== 'owner'
                  ? <select className="input input-sm" value={p.role} aria-label={`Role for ${p.email}`}
                      onChange={async e => { const { ok, data } = await call(`/api/team/members/${p.memberId}`, 'PATCH', { role: e.target.value }); show(ok, data, `${p.email} is now ${ROLE[e.target.value]!.toLowerCase()}.`); }}>
                      <option value="member">Member</option><option value="admin">Admin</option></select>
                  : <span className={p.role === 'owner' ? 'badge badge-active' : 'badge'}>{ROLE[p.role!] ?? p.role}</span>)
                  : invited.has(p.email) ? <span className="badge badge-paused">Invited</span>
                  : admin ? <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={busy === p.email} onClick={() => invite(p.email)}>{busy === p.email ? 'Sending…' : 'Invite'}</button>
                  : <span className="hint">Not invited</span>}</td>
                <td>{gmailCell(p)}</td>
                <td>{p.senderId ? (canEditProfile
                  ? <button type="button" className="btn btn-quiet link-btn" onClick={() => setEditing(editing === p.email ? null : p.email)}>{p.bookingLink ? short(p.bookingLink) : 'Add'}</button>
                  : <span className="hint">{p.bookingLink ? short(p.bookingLink) : '—'}</span>) : <span className="hint">—</span>}</td>
                <td>{canRemove(p) && <button type="button" className="btn btn-quiet" onClick={() => remove(p)}>{p.userId === me.id ? 'Leave' : 'Remove'}</button>}</td>
              </tr>
              {editing === p.email && p.senderId && <tr className="row-sub"><td colSpan={5}>
                <SenderProfile id={p.senderId} bookingLink={p.bookingLink ?? null} fields={p.fields ?? {}} defs={senderFields} onDone={() => setEditing(null)} />
              </td></tr>}
            </Fragment>
          );
        })}</tbody>
      </table></div>

      {admin && invites.length > 0 && (
        <section className="card">
          <h2>Waiting to accept</h2>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Email</th><th>Role</th><th>Expires</th><th /></tr></thead>
            <tbody>{invites.map(i => (
              <tr key={i.id}><td>{i.email}</td><td>{ROLE[i.role ?? 'member']}</td><td>{date(i.expiresAt)}</td>
                <td><span className="row-inline">
                  <button type="button" className="btn btn-quiet" onClick={async () => { await navigator.clipboard.writeText(`${appUrl}/invite/${i.id}`); setMsg({ kind: 'info', text: 'Invitation link copied. It only works for that email address.' }); }}>Copy link</button>
                  <button type="button" className="btn btn-quiet" onClick={async () => { const { ok, data } = await call(`/api/team/invitations/${i.id}`, 'DELETE'); show(ok, data, 'Invitation cancelled.'); }}>Cancel</button>
                </span></td></tr>))}</tbody>
          </table></div>
        </section>
      )}

      {orphans.length > 0 && (
        <section className="card">
          <h2>Mailboxes not matched to anyone</h2>
          <p className="hint">Sequences only send from a mailbox whose address matches a HubSpot user.</p>
          {orphans.map(m => <div key={m.id} className="row-inline"><strong>{m.email}</strong>
            {(m.userId === me.id || admin) && <button type="button" className="btn btn-quiet" onClick={() => disconnect(m, m.email)}>Disconnect</button>}</div>)}
        </section>
      )}

      {hub && <details className="card help">
        <summary>How replies stop sequences</summary>
        <p>Firstword spots email replies through HubSpot, so each person’s inbox needs to be connected to HubSpot (in HubSpot: <strong>Settings → General → Email → Connect personal email</strong>). Without it, a sequence keeps going after someone replies. Text replies always stop a sequence.</p>
      </details>}
    </main>
  );
}

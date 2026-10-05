'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type Role = 'owner' | 'admin' | 'member';
type Member = { id: string; userId: string; role: string; name: string; email: string; joinedAt: string };
type Invite = { id: string; email: string; role: string | null; expiresAt: string };
const ROLE: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' };
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};
const date = (s: string) => new Date(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export function TeamView({ me, myRole, members, invites, appUrl }: { me: string; myRole: Role; members: Member[]; invites: Invite[]; appUrl: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const canInvite = myRole !== 'member';
  const show = (ok: boolean, data: { problems?: string[] }, good: string) => { setMsg(ok ? { kind: 'info', text: good } : { kind: 'error', text: data.problems?.[0] ?? 'Something went wrong. Try again.' }); if (ok) router.refresh(); };

  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), email = String(f.get('email') ?? '').trim();
    setBusy(true);
    const { ok, data } = await call('/api/team/invite', 'POST', { email, role: f.get('role') });
    setBusy(false); show(ok, data, `Invitation sent to ${email}.`);
    if (ok) e.currentTarget.reset();
  }
  const canRemove = (m: Member) => m.role !== 'owner' && (m.userId === me || (myRole === 'owner') || (myRole === 'admin' && m.role === 'member'));

  return (
    <main className="page page-wide">
      <header className="page-head"><div><h1>Team</h1><p>Everyone here can see sequences and reports, and connects their own Gmail. Owners and admins turn sequences on and manage connections, settings and people.</p></div></header>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}

      {canInvite && (
        <form className="card invite-form" onSubmit={invite}>
          <h2>Invite someone</h2>
          <div className="row-inline">
            <input className="input" name="email" type="email" required placeholder="name@company.com" aria-label="Email address" style={{ flex: '1 1 16rem', width: 'auto' }} />
            <select className="input input-sm" name="role" defaultValue="member" aria-label="Role" style={{ height: '2.875rem' }}>
              <option value="member">Member</option>
              {myRole === 'owner' && <option value="admin">Admin</option>}
            </select>
            <button className="btn btn-primary btn-auto" disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</button>
          </div>
          <p className="hint">Members build sequences and send from their own Gmail. Admins can also turn sequences on and manage connections, settings and people. The invitation works for 7 days, only for that email address.</p>
        </form>
      )}

      <div className="table-wrap"><table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th><th /></tr></thead>
        <tbody>{members.map(m => (
          <tr key={m.id}>
            <td>{m.name || '—'}{m.userId === me && <span className="hint"> (you)</span>}</td>
            <td>{m.email}</td>
            <td>{myRole === 'owner' && m.role !== 'owner'
              ? <select className="input input-sm" value={m.role} aria-label={`Role for ${m.email}`}
                  onChange={async e => { const { ok, data } = await call(`/api/team/members/${m.id}`, 'PATCH', { role: e.target.value }); show(ok, data, `${m.email} is now ${ROLE[e.target.value]!.toLowerCase()}.`); }}>
                  <option value="member">Member</option><option value="admin">Admin</option></select>
              : <span className={m.role === 'owner' ? 'badge badge-active' : 'badge'}>{ROLE[m.role] ?? m.role}</span>}</td>
            <td>{date(m.joinedAt)}</td>
            <td>{canRemove(m) && <button type="button" className="btn btn-quiet" onClick={async () => {
              const self = m.userId === me;
              if (!confirm(self ? 'Leave this workspace? You’ll lose access straight away.' : `Remove ${m.email}? They lose access straight away, and their Gmail is disconnected from this workspace. Contacts in sequences they send for wait until someone else sends them.`)) return;
              const { ok, data } = await call(`/api/team/members/${m.id}`, 'DELETE');
              if (ok && self) { location.href = '/onboarding'; return; }
              show(ok, data, `${m.email} was removed.`);
            }}>{m.userId === me ? 'Leave' : 'Remove'}</button>}</td>
          </tr>))}</tbody>
      </table></div>

      {canInvite && invites.length > 0 && (
        <section className="card">
          <h2>Waiting to accept</h2>
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Email</th><th>Role</th><th>Expires</th><th /></tr></thead>
            <tbody>{invites.map(i => (
              <tr key={i.id}>
                <td>{i.email}</td><td>{ROLE[i.role ?? 'member']}</td><td>{date(i.expiresAt)}</td>
                <td><span className="row-inline">
                  <button type="button" className="btn btn-quiet" onClick={async () => { await navigator.clipboard.writeText(`${appUrl}/invite/${i.id}`); setMsg({ kind: 'info', text: 'Invitation link copied. It only works for that email address.' }); }}>Copy link</button>
                  <button type="button" className="btn btn-quiet" onClick={async () => { const { ok, data } = await call(`/api/team/invitations/${i.id}`, 'DELETE'); show(ok, data, 'Invitation cancelled.'); }}>Cancel</button>
                </span></td>
              </tr>))}</tbody>
          </table></div>
        </section>
      )}
    </main>
  );
}

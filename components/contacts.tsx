'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';

type Contact = { id: string; email: string | null; phone: string | null; firstName: string | null; lastName: string | null; ownerSenderId: string | null; source: string; createdAt: string };
const FROM: Record<string, string> = { manual: 'By hand', import: 'Spreadsheet', quo: 'Quo' };
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};

export function ContactsView({ contacts, total, q, page, senders, sequences, canDelete }: {
  contacts: Contact[]; total: number; q: string; page: number; canDelete: boolean;
  senders: { id: string; label: string }[]; sequences: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const owner = (id: string | null) => senders.find(s => s.id === id)?.label ?? '—';
  const show = (ok: boolean, data: { problems?: string[] }, good: string) => { setMsg(ok ? { kind: 'info', text: good } : { kind: 'error', text: data.problems?.[0] ?? 'Something went wrong.' }); if (ok) router.refresh(); return ok; };

  async function save(e: FormEvent<HTMLFormElement>, id?: string) {
    e.preventDefault(); const f = new FormData(e.currentTarget), v = (k: string) => String(f.get(k) ?? '').trim() || null;
    setBusy(true);
    const body = { email: v('email'), phone: v('phone'), firstName: v('firstName'), lastName: v('lastName'), ownerSenderId: v('owner'), ...(id ? {} : { consent: f.get('consent') === 'on' }) };
    const { ok, data } = await call(id ? `/api/contacts/${id}` : '/api/contacts', id ? 'PATCH' : 'POST', body);
    setBusy(false);
    if (show(ok, data, id ? 'Contact saved.' : 'Contact added.')) { setAdding(false); setEditing(null); }
  }
  const form = (c?: Contact) => (
    <form className="contact-form" onSubmit={e => save(e, c?.id)}>
      <div className="contact-grid">
        <label className="field"><span>First name</span><input className="input" name="firstName" defaultValue={c?.firstName ?? ''} maxLength={120} /></label>
        <label className="field"><span>Last name</span><input className="input" name="lastName" defaultValue={c?.lastName ?? ''} maxLength={120} /></label>
        <label className="field"><span>Email</span><input className="input" name="email" type="email" defaultValue={c?.email ?? ''} maxLength={320} /></label>
        <label className="field"><span>Phone</span><input className="input" name="phone" type="tel" defaultValue={c?.phone ?? ''} maxLength={40} placeholder="(512) 555-0101" /></label>
        <label className="field"><span>Owner</span><select className="input" name="owner" defaultValue={c?.ownerSenderId ?? ''}>
          <option value="">The workspace owner</option>{senders.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      {!c && <label className="check"><input type="checkbox" name="consent" required /> This person agreed to hear from us by email or text.</label>}
      <div className="row-inline">
        <button className="btn btn-primary btn-sm btn-auto" disabled={busy}>{busy ? 'Saving…' : c ? 'Save' : 'Add contact'}</button>
        <button type="button" className="btn btn-quiet" onClick={() => { setAdding(false); setEditing(null); }}>Cancel</button>
      </div>
    </form>
  );

  const pages = Math.max(1, Math.ceil(total / 50));
  const nav = (p: number) => `/app/contacts?${new URLSearchParams({ ...(q ? { q } : {}), ...(p ? { page: String(p) } : {}) })}`;
  return (
    <main className="page page-wide">
      <header className="page-head">
        <div><h1>Contacts</h1><p>{total.toLocaleString()} {total === 1 ? 'contact' : 'contacts'}. Import a spreadsheet, or add people by hand.</p></div>
        <div className="row-inline"><a className="btn btn-primary btn-auto" href="/app/contacts/import">Import spreadsheet</a>
          <button type="button" className="btn btn-secondary btn-auto" onClick={() => { setAdding(true); setEditing(null); }}>+ Add contact</button></div>
      </header>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
      {adding && <section className="card"><h2>Add a contact</h2>{form()}</section>}
      <form className="row-inline" method="get"><input className="input input-sm" name="q" defaultValue={q} placeholder="Search name, email or phone" aria-label="Search contacts" style={{ maxWidth: '22rem', width: '100%' }} />
        <button className="btn btn-secondary btn-sm btn-auto">Search</button></form>
      {contacts.length === 0 ? <div className="empty"><h2>{q ? 'No matches' : 'No contacts yet'}</h2><p>{q ? 'Try another name, email or phone.' : 'Import a spreadsheet to get started.'}</p></div> : (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Owner</th><th>Added</th><th /></tr></thead>
          <tbody>{contacts.flatMap(c => [
            <tr key={c.id}>
              <td><strong>{[c.firstName, c.lastName].filter(Boolean).join(' ') || '—'}</strong></td>
              <td>{c.email ?? <span className="hint">—</span>}</td><td>{c.phone ?? <span className="hint">—</span>}</td>
              <td>{owner(c.ownerSenderId)}</td>
              <td><span className="hint">{FROM[c.source] ?? c.source}, {new Date(c.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></td>
              <td><span className="row-inline">
                {sequences.length > 0 && <select className="input input-sm" value="" aria-label="Add to sequence" onChange={async e => {
                  const s = sequences.find(x => x.id === e.target.value); if (!s) return;
                  const { ok, data } = await call(`/api/contacts/${c.id}/enroll`, 'POST', { campaignId: s.id });
                  show(ok, data, `Added to ${s.name}.`);
                }}><option value="">Add to sequence…</option>{sequences.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
                <button type="button" className="btn btn-quiet" onClick={() => { setEditing(editing === c.id ? null : c.id); setAdding(false); }}>Edit</button>
                {canDelete && <button type="button" className="btn btn-quiet" onClick={async () => {
                  if (!confirm('Delete this contact? Any sequence they’re in stops for them.')) return;
                  const { ok, data } = await call(`/api/contacts/${c.id}`, 'DELETE'); show(ok, data, 'Contact deleted.');
                }}>Delete</button>}
              </span></td>
            </tr>,
            ...(editing === c.id ? [<tr key={`${c.id}-e`} className="row-sub"><td colSpan={6}>{form(c)}</td></tr>] : []),
          ])}</tbody>
        </table></div>
      )}
      {pages > 1 && <p className="row-inline">{page > 0 && <a className="btn btn-secondary btn-sm btn-auto" href={nav(page - 1)}>Previous</a>}
        <span className="hint">Page {page + 1} of {pages}</span>{page + 1 < pages && <a className="btn btn-secondary btn-sm btn-auto" href={nav(page + 1)}>Next</a>}</p>}
    </main>
  );
}

import { notFound } from 'next/navigation';
import { account } from '@/lib/backstage/queries';
import { AccountActions, AddNote, LoginAs } from '@/components/backstage';

export default async function Account({ params }: { params: Promise<{ key: string; id: string }> }) {
  const { key, id } = await params;
  const a = await account(id);
  if (!a) notFound();
  const t = a.tenant, paused = Boolean((t.features as Record<string, boolean>)?.sendingPaused);
  const when = (d: Date | string | null) => (d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
  return (
    <main className="page page-wide">
      <header className="page-head">
        <div><h1>{t.name}</h1><p>{t.status.replace('_', ' ')} · plan {t.plan}{t.hubspotPortalId ? ` · HubSpot portal ${t.hubspotPortalId}` : ''} · created {when(t.createdAt)}{paused ? ' · sending paused' : ''}</p></div>
        <AccountActions base={`/backstage/${key}`} tenantId={t.id} status={t.status} plan={t.plan} paused={paused} />
      </header>

      <section className="card"><h2>People</h2>
        <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Last seen</th><th /></tr></thead>
          <tbody>{a.members.map(m => <tr key={m.userId}><td>{m.name}</td><td>{m.email}</td><td>{m.role}</td><td>{when(m.lastSeen)}</td>
            <td><LoginAs base={`/backstage/${key}`} tenantId={t.id} userId={m.userId} email={m.email} /></td></tr>)}</tbody></table></div>
      </section>

      <section className="card"><h2>Connections</h2>
        {a.conns.length === 0 ? <p className="hint">Nothing connected.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Type</th><th>Account</th><th>Status</th><th>Last problem</th></tr></thead>
          <tbody>{a.conns.map((c, i) => <tr key={i}><td>{c.provider}</td><td>{c.account}</td><td>{c.status === 'active' ? <span className="badge badge-active">OK</span> : <span className="badge badge-bad">{c.status.replace('_', ' ')}</span>}</td><td className="detail">{c.lastError ?? ''}</td></tr>)}</tbody></table></div>}
      </section>

      <section className="card"><h2>Sequences</h2>
        {a.seqs.length === 0 ? <p className="hint">None yet.</p> : <div className="table-wrap"><table className="table"><thead><tr><th>Name</th><th>Status</th><th>In it now</th><th>Sent, all time</th></tr></thead>
          <tbody>{a.seqs.map(s => <tr key={s.id}><td>{s.name}</td><td>{s.status}</td><td>{s.active}</td><td>{s.sent}</td></tr>)}</tbody></table></div>}
      </section>

      <div className="bs-cols">
        <section className="card"><h2>Notes</h2><p className="hint">Only visible in Backstage.</p>
          <AddNote base={`/backstage/${key}`} tenantId={t.id} />
          {a.notes.map(n => <div key={n.id} className="bs-note"><p>{n.body}</p><span className="hint">{n.author}, {when(n.createdAt)}</span></div>)}
        </section>
        <section className="card"><h2>Recent activity</h2>
          {a.recent.length === 0 ? <p className="hint">Nothing yet.</p> : <ul className="bs-list">{a.recent.map(e => <li key={e.id}><strong>{e.type}</strong> <span className="hint">{when(e.at)}</span><div className="detail">{e.detail}</div></li>)}</ul>}
          <h2>Audit log</h2>
          <ul className="bs-list">{a.audit.map(x => <li key={x.id}><strong>{x.action}</strong> <span className="hint">{x.actor.startsWith('backstage:') ? x.actor : 'workspace user'}, {when(x.createdAt)}</span></li>)}</ul>
        </section>
      </div>
    </main>
  );
}

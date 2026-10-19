'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Num = { id: string; number: string; name: string; usRestricted: boolean; users: string[] };
type Conn = { status: string; keyLast4: string; webhook: boolean; lastError: string | null; numbers: Num[] };
type Sender = { id: string; label: string; email: string; quoNumberId: string | null };
const call = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};

function KeyForm({ label, onDone }: { label: string; onDone: () => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="stack" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr(null);
      const { ok, data } = await call('/api/connections/quo', 'POST', { apiKey: key });
      setBusy(false);
      if (!ok) { setErr(data.problems?.[0] ?? 'That didn’t work. Try again.'); return; }
      setKey(''); onDone();
    }}>
      <label className="field"><span><strong>Quo API key</strong></span>
        <input className="input" type="password" autoComplete="off" spellCheck={false} value={key} onChange={e => setKey(e.target.value)} placeholder="Paste your key" required /></label>
      {err && <p className="notice notice-error" role="alert">{err}</p>}
      <div><button className="btn btn-primary btn-auto" disabled={busy || key.trim().length < 10}>{busy ? 'Checking with Quo…' : label}</button></div>
    </form>
  );
}

export function QuoSetup({ connection, senders, canEdit }: { connection: Conn | null; senders: Sender[]; canEdit: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const refresh = () => router.refresh();

  if (!connection) return (
    <section className="card">
      <h2>Connect Quo</h2>
      {!canEdit ? <p>Ask a workspace owner or admin to connect Quo.</p> : <>
        <ol className="quo-steps">
          <li>In Quo, open <strong>Settings → API</strong>. You need to be a Quo owner or admin.</li>
          <li>Click <strong>Generate API key</strong> and name it <code>Firstword</code>.</li>
          <li>Copy the key and paste it below.</li>
        </ol>
        <KeyForm label="Connect Quo" onDone={() => { setMsg({ kind: 'info', text: 'Quo connected. Check which number each person texts from below.' }); refresh(); }} />
        <p className="hint">Firstword uses the key only to send your sequence texts, receive replies and STOP requests, and read your numbers. It’s stored encrypted and never shown again. You can delete it in Quo at any time.</p>
      </>}
      {msg && <p className={`notice notice-${msg.kind}`}>{msg.text}</p>}
    </section>
  );

  const anyRestricted = connection.numbers.some(n => n.usRestricted);
  return (<>
    {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
    <section className="card">
      <div className="row-inline" style={{ justifyContent: 'space-between' }}>
        <h2>{connection.status === 'active' ? 'Quo is connected' : 'Quo needs reconnecting'}</h2>
        {connection.status === 'active' ? <span className="badge badge-active">Connected</span> : <span className="badge badge-bad">Reconnect</span>}
      </div>
      <p className="hint">API key ending <code>…{connection.keyLast4}</code>. {connection.webhook ? 'Replies and STOP requests come back to Firstword automatically.' : 'Firstword couldn’t set up reply tracking in Quo. Replace the key to try again.'}</p>
      {connection.status !== 'active' && connection.lastError && <p className="notice notice-error">{connection.lastError}. Paste a new key to reconnect.</p>}
      {anyRestricted && <p className="notice notice-info">Some numbers can’t text US contacts yet. In Quo, finish <strong>US carrier registration</strong> for them; until it’s approved, texts to US numbers wait.</p>}
    </section>

    <section className="card">
      <h2>Who texts from which number</h2>
      <p className="hint">Each person’s texts come from the number chosen here. Firstword matched people to numbers by their Quo email; change any you need.</p>
      <div className="table-wrap"><table className="table">
        <thead><tr><th>Person</th><th>Texts from</th></tr></thead>
        <tbody>{senders.map(s => (
          <tr key={s.id}><td><strong>{s.label}</strong>{s.label !== s.email && <div className="hint">{s.email}</div>}</td>
            <td><select className="input input-sm" disabled={!canEdit} value={s.quoNumberId ?? ''} aria-label={`Number for ${s.label}`} onChange={async e => {
              const { ok, data } = await call('/api/connections/quo/assign', 'PUT', { senderId: s.id, quoNumberId: e.target.value || null });
              setMsg(ok ? { kind: 'info', text: 'Saved.' } : { kind: 'error', text: data.problems?.[0] ?? 'Couldn’t save.' }); if (ok) refresh();
            }}>
              <option value="">No number (texts wait)</option>
              {connection.numbers.map(n => <option key={n.id} value={n.id}>{n.name ? `${n.name}, ` : ''}{n.number}</option>)}
            </select></td></tr>))}</tbody>
      </table></div>
      {canEdit && <div className="row-inline">
        <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={async () => {
          const { ok, data } = await call('/api/connections/quo/refresh', 'POST'); setMsg(ok ? { kind: 'info', text: `Numbers refreshed: ${data.numbers} found.` } : { kind: 'error', text: data.problems?.[0] ?? 'Couldn’t refresh.' }); if (ok) refresh();
        }}>Refresh numbers</button>
      </div>}
    </section>

    {canEdit && <section className="card">
      <h2>Key and connection</h2>
      {replacing ? <KeyForm label="Replace key" onDone={() => { setReplacing(false); setMsg({ kind: 'info', text: 'Key replaced.' }); refresh(); }} />
        : <div className="row-inline">
          <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => setReplacing(true)}>Replace key</button>
          <button type="button" className="btn btn-quiet" onClick={async () => {
            if (!confirm('Disconnect Quo? Text steps will wait until Quo is connected again. Firstword removes its webhook from Quo and deletes the key.')) return;
            await call('/api/connections/quo', 'DELETE'); refresh();
          }}>Disconnect</button>
        </div>}
    </section>}
  </>);
}

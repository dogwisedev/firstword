'use client';
// Settings → Fields: define custom sender and workspace fields, and set workspace values.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Def = { id: string; scope: 'sender' | 'workspace'; key: string; label: string };
const post = async (url: string, method: string, body?: unknown) => {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};

export function FieldsSettings({ defs, values, bookingLinkFallback, canEdit }: { defs: Def[]; values: Record<string, string>; bookingLinkFallback: string | null; canEdit: boolean }) {
  const router = useRouter();
  const [vals, setVals] = useState(values);
  const [fallback, setFallback] = useState(bookingLinkFallback ?? '');
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [adding, setAdding] = useState<{ scope: 'sender' | 'workspace'; label: string } | null>(null);
  const ws = defs.filter(d => d.scope === 'workspace'), sd = defs.filter(d => d.scope === 'sender');

  async function add() {
    if (!adding?.label.trim()) return;
    const { ok, data } = await post('/api/fields', 'POST', adding);
    if (!ok) { setMsg({ kind: 'error', text: data.problems?.[0] ?? 'Couldn’t add the field.' }); return; }
    setAdding(null); setMsg({ kind: 'info', text: `Added {{${data.field.scope}.${data.field.key}}}.` }); router.refresh();
  }
  async function remove(d: Def) {
    if (!confirm(`Remove {{${d.scope}.${d.key}}}? Messages that use it will need changing before their sequence can be turned on again.`)) return;
    await post(`/api/fields/${d.id}`, 'DELETE'); router.refresh();
  }
  async function saveValues() {
    const { ok, data } = await post('/api/settings/fields', 'PUT', { bookingLinkFallback: fallback || null, values: vals });
    setMsg(ok ? { kind: 'info', text: 'Fields saved.' } : { kind: 'error', text: data.problems?.[0] ?? 'Couldn’t save.' });
    if (ok) router.refresh();
  }
  const addRow = (scope: 'sender' | 'workspace') => canEdit && (adding?.scope === scope ? (
    <div className="row-inline">
      <input className="input input-sm" autoFocus placeholder={scope === 'sender' ? 'e.g. Direct phone' : 'e.g. Review link'} maxLength={60} value={adding.label}
        onChange={e => setAdding({ scope, label: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setAdding(null); }} />
      <button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={add}>Add</button>
      <button type="button" className="btn btn-quiet" onClick={() => setAdding(null)}>Cancel</button>
    </div>
  ) : <button type="button" className="btn btn-quiet ab-start" onClick={() => setAdding({ scope, label: '' })}>+ Add {scope} field</button>);

  return (
    <section className="card" id="fields">
      <h2>Fields</h2>
      <p className="hint">Use these in any message with Insert field. Sender fields are filled in by each person on the Senders page; workspace fields have one value for everyone.</p>
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}

      <h3 className="fields-h">Workspace fields</h3>
      <div className="field-list">
        <div className="field-row">
          <div><strong>Default booking link</strong><code>used when a sender has none</code></div>
          <input className="input input-sm" disabled={!canEdit} placeholder="https://…" maxLength={500} value={fallback} onChange={e => setFallback(e.target.value)} />
          <span />
        </div>
        {ws.map(d => (
          <div className="field-row" key={d.id}>
            <div><strong>{d.label}</strong><code>{`{{workspace.${d.key}}}`}</code></div>
            <input className="input input-sm" disabled={!canEdit} maxLength={500} value={vals[d.key] ?? ''} onChange={e => setVals(v => ({ ...v, [d.key]: e.target.value }))} />
            {canEdit ? <button type="button" className="icon-btn" aria-label={`Remove ${d.label}`} onClick={() => remove(d)}>✕</button> : <span />}
          </div>
        ))}
      </div>
      {addRow('workspace')}
      {canEdit && <div><button type="button" className="btn btn-primary btn-sm btn-auto" onClick={saveValues}>Save workspace fields</button></div>}

      <h3 className="fields-h">Sender fields</h3>
      <div className="field-list">
        {[{ key: 'first_name', label: 'First name' }, { key: 'name', label: 'Full name' }, { key: 'email', label: 'Email' }, { key: 'booking_link', label: 'Booking link' }].map(b => (
          <div className="field-row" key={b.key}><div><strong>{b.label}</strong><code>{`{{sender.${b.key}}}`}</code></div><span className="hint">Built in</span><span /></div>
        ))}
        {sd.map(d => (
          <div className="field-row" key={d.id}>
            <div><strong>{d.label}</strong><code>{`{{sender.${d.key}}}`}</code></div><span className="hint">Each sender fills this in</span>
            {canEdit ? <button type="button" className="icon-btn" aria-label={`Remove ${d.label}`} onClick={() => remove(d)}>✕</button> : <span />}
          </div>
        ))}
      </div>
      {addRow('sender')}
    </section>
  );
}

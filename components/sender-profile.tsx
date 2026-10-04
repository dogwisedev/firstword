'use client';
// A sender's booking link and custom fields (Senders page).
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function SenderProfile({ id, bookingLink, fields, defs, onDone }: {
  id: string; bookingLink: string | null; fields: Record<string, string>; defs: { key: string; label: string }[]; onDone: () => void;
}) {
  const router = useRouter();
  const [link, setLink] = useState(bookingLink ?? '');
  const [vals, setVals] = useState(fields);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    const r = await fetch(`/api/senders/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingLink: link || null, fields: vals }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.problems?.[0] ?? 'Couldn’t save.'); return; }
    router.refresh(); onDone();
  }
  return (
    <div className="profile-form">
      <label className="field"><span>Booking link <code>{'{{sender.booking_link}}'}</code></span>
        <input className="input input-sm" placeholder="https://…" maxLength={500} value={link} onChange={e => setLink(e.target.value)} /></label>
      {defs.map(d => (
        <label className="field" key={d.key}><span>{d.label} <code>{`{{sender.${d.key}}}`}</code></span>
          <input className="input input-sm" maxLength={500} value={vals[d.key] ?? ''} onChange={e => setVals(v => ({ ...v, [d.key]: e.target.value }))} /></label>
      ))}
      {err && <p className="notice notice-error" role="alert">{err}</p>}
      <div className="row-inline">
        <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn btn-quiet" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

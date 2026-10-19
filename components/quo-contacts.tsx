'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const post = async (action: 'enable' | 'sync' | 'disable') => {
  const r = await fetch('/api/connections/quo/contacts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
};
const summary = (d: { total?: number; created?: number; updated?: number; removed?: number; complete?: boolean }) =>
  `${(d.total ?? 0).toLocaleString()} contacts in Quo: ${d.created ?? 0} added, ${d.updated ?? 0} updated${d.removed ? `, ${d.removed} removed` : ''}.${d.complete === false ? ' The rest follow in the next sync.' : ''}`;

/** Home: "Use Quo contacts". */
export function UseQuoContactsButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (<>
    <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={busy} onClick={async () => {
      setBusy(true); setErr(null);
      const { ok, data } = await post('enable');
      setBusy(false);
      if (!ok) { setErr(data.problems?.[0] ?? 'That didn’t work. Try again.'); return; }
      router.push('/app/contacts'); router.refresh();
    }}>{busy ? 'Bringing in your Quo contacts…' : 'Use Quo contacts'}</button>
    {err && <p className="notice notice-error" role="alert">{err}</p>}
  </>);
}

/** The Quo page: sync status and controls. */
export function QuoContactsPanel({ state, canEdit, hubspotMode }: { state: { enabled: boolean; lastSyncAt?: string; total?: number; error?: string }; canEdit: boolean; hubspotMode: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const go = async (action: 'enable' | 'sync' | 'disable') => {
    setBusy(true); setMsg(null);
    const { ok, data } = await post(action);
    setBusy(false);
    setMsg(ok ? { kind: 'info', text: action === 'disable' ? 'Syncing stopped. The contacts already here stay.' : summary(data) } : { kind: 'error', text: data.problems?.[0] ?? 'That didn’t work.' });
    router.refresh();
  };
  return (
    <section className="card">
      <h2>Contacts</h2>
      {hubspotMode ? <p className="hint">This workspace’s contacts come from HubSpot, so Quo contacts aren’t used.</p>
        : state.enabled ? <>
          <p>Your Quo contacts are your customer list{typeof state.total === 'number' ? <>: <strong>{state.total.toLocaleString()}</strong> in Quo</> : null}. Firstword checks Quo for changes every 30 minutes{state.lastSyncAt ? <>, last at {new Date(state.lastSyncAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</> : null}.</p>
          <p className="hint">Change contacts in Quo: Quo is the source, so edits made here are replaced on the next sync. Contacts deleted in Quo leave Firstword too, and their sequences stop.</p>
          {state.error && <p className="notice notice-error">{state.error}</p>}
          {canEdit && <div className="row-inline">
            <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={busy} onClick={() => go('sync')}>{busy ? 'Syncing…' : 'Sync now'}</button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => go('disable')}>Stop syncing</button>
          </div>}
        </> : <>
          <p>Use the contacts in your Quo workspace as your customer list. New and changed contacts come across automatically.</p>
          <p className="hint">Existing Quo contacts don’t count as new for “anyone new” triggers; only people added to Quo after a sequence is turned on do.</p>
          {canEdit && <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={busy} onClick={() => go('enable')}>{busy ? 'Bringing in your Quo contacts…' : 'Use Quo contacts'}</button>}
        </>}
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  );
}

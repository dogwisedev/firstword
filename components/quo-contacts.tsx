'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Action = 'enable' | 'sync' | 'disable' | 'remove';
type Result = { done?: boolean; busy?: boolean; total?: number; created?: number; updated?: number; removed?: number; run?: { seen: number }; problems?: string[] };
const post = async (action: Action): Promise<{ ok: boolean; data: Result }> => {
  try {
    const r = await fetch('/api/connections/quo/contacts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) });
    return { ok: r.ok, data: await r.json().catch(() => ({ problems: [r.status === 504 ? 'That round took too long. Try again; it carries on where it stopped.' : 'That didn’t work.'] })) };
  } catch { return { ok: false, data: { problems: ['Lost the connection. Try again; it carries on where it stopped.'] } }; }
};
const n = (x?: number) => (x ?? 0).toLocaleString();

/** Runs rounds until a full pass is done, reporting progress. */
async function runPass(first: 'enable' | 'sync', progress: (seen: number) => void): Promise<{ ok: boolean; data: Result }> {
  let res = await post(first);
  while (res.ok && !res.data.done) {
    if (res.data.run) progress(res.data.run.seen);
    if (res.data.busy) await new Promise(r => setTimeout(r, 3000));
    res = await post('sync');
  }
  return res;
}

/** Home: "Use Quo contacts". */
export function UseQuoContactsButton() {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (<>
    <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={busy !== null} onClick={async () => {
      setBusy(0); setErr(null);
      const { ok, data } = await runPass('enable', setBusy);
      setBusy(null);
      if (!ok) { setErr(data.problems?.[0] ?? 'That didn’t work. Try again.'); return; }
      router.push('/app/contacts'); router.refresh();
    }}>{busy === null ? 'Use Quo contacts' : busy ? `Importing… ${n(busy)} so far` : 'Importing…'}</button>
    {busy !== null && <p className="hint">Big lists take a few minutes. You can leave this page: it carries on in the background.</p>}
    {err && <p className="notice notice-error" role="alert">{err}</p>}
  </>);
}

/** The Quo page: sync status and controls. */
export function QuoContactsPanel({ state, canEdit, hubspotMode, quoCount }: {
  state: { enabled: boolean; lastSyncAt?: string; total?: number; error?: string; run?: { seen: number } }; canEdit: boolean; hubspotMode: boolean; quoCount: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const pass = async (first: 'enable' | 'sync') => {
    setBusy('Starting…'); setMsg(null);
    const { ok, data } = await runPass(first, seen => setBusy(`Importing… ${n(seen)} so far`));
    setBusy(null);
    setMsg(ok ? { kind: 'info', text: `${n(data.total)} contacts in Quo: ${n(data.created)} added, ${n(data.updated)} updated${data.removed ? `, ${n(data.removed)} removed` : ''}.` }
      : { kind: 'error', text: data.problems?.[0] ?? 'That didn’t work.' });
    router.refresh();
  };
  const once = async (action: 'disable' | 'remove') => {
    if (action === 'remove' && !confirm(`Stop syncing and delete all ${n(quoCount)} contacts that came from Quo? Their sequences stop. Nothing changes in Quo.`)) return;
    setBusy(action === 'remove' ? 'Removing…' : 'Stopping…'); setMsg(null);
    const { ok, data } = await post(action);
    setBusy(null);
    setMsg(ok ? { kind: 'info', text: action === 'remove' ? `Removed ${n(data.removed)} Quo contacts.` : 'Syncing stopped. The contacts already here stay.' } : { kind: 'error', text: data.problems?.[0] ?? 'That didn’t work.' });
    router.refresh();
  };
  const removeButton = canEdit && quoCount > 0 && <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => once('remove')}>Remove Quo contacts ({n(quoCount)})</button>;

  return (
    <section className="card">
      <h2>Contacts</h2>
      {hubspotMode ? <p className="hint">This workspace’s contacts come from HubSpot, so Quo contacts aren’t used.</p>
        : state.enabled ? <>
          {state.run ? <p>Importing from Quo: <strong>{n(state.run.seen)}</strong> read so far. It carries on in the background every few minutes.</p>
            : <p>Your Quo contacts are your customer list{typeof state.total === 'number' ? <>: <strong>{n(state.total)}</strong> in Quo</> : null}. Firstword checks Quo for changes every 30 minutes{state.lastSyncAt ? <>, last at {new Date(state.lastSyncAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</> : null}.</p>}
          <p className="hint">Change contacts in Quo: Quo is the source, so edits made here are replaced on the next sync. Contacts deleted in Quo leave Firstword too, and their sequences stop.</p>
          {state.error && <p className="notice notice-error">{state.error}</p>}
          {canEdit && <div className="row-inline">
            <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!!busy} onClick={() => pass('sync')}>{busy ?? (state.run ? 'Continue now' : 'Sync now')}</button>
            <button type="button" className="btn btn-quiet" disabled={!!busy} onClick={() => once('disable')}>Stop syncing</button>
            {removeButton}
          </div>}
        </> : <>
          <p>Use the contacts in your Quo workspace as your customer list. New and changed contacts come across automatically.</p>
          <p className="hint">Existing Quo contacts don’t count as new for “anyone new” triggers; only people added to Quo after a sequence is turned on do.</p>
          {canEdit && <div className="row-inline">
            <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={!!busy} onClick={() => pass('enable')}>{busy ?? 'Use Quo contacts'}</button>
            {removeButton}
          </div>}
        </>}
      {busy && busy.startsWith('Importing') && <p className="hint">Big lists take a few minutes. You can leave this page: it carries on in the background.</p>}
      {msg && <p className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  );
}

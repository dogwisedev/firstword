'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DAYS, LIMITS, readinessProblems } from '@/lib/sequences/rules';
import { knownFields } from '@/lib/fields/rules';
import { StepsEditor } from './steps';
import { TriggersEditor } from './triggers';
import { ContactsTab } from './contacts';
import type { VersionStats } from './ab';
import { newKey, strip, type EState, type Props, type Sender } from './types';

type ServerSeq = {
  id: string; name: string; status: EState['status']; version: number; folderId: string | null;
  senderRule: EState['senderRule']; fixedSenderId: string | null;
  sendStartMins: number | null; sendEndMins: number | null; sendDays: string[] | null;
  maxEnrollPerDay: number | null; maxSendsPerDay: number | null; stopOnReply: boolean;
  steps: { id: string; channel: 'email' | 'sms'; delayMinutes: number; subject: string | null; body: string; format: 'plain' | 'design'; designId: string | null; variants: EState['steps'][number]['variants'] | null }[];
  triggers: { id: string; kind: 'start' | 'stop'; object: 'contact' | 'deal'; conditions: EState['triggers'][number]['conditions'];
    mode: 'new_only' | 'include_existing'; allowReenroll: boolean; dealContacts: 'primary' | 'all'; active: boolean }[];
};

const fromServer = (s: ServerSeq): EState => ({
  version: s.version, name: s.name, status: s.status, folderId: s.folderId, senderRule: s.senderRule, fixedSenderId: s.fixedSenderId,
  sendStartMins: s.sendStartMins, sendEndMins: s.sendEndMins, sendDays: s.sendDays as EState['sendDays'],
  maxEnrollPerDay: s.maxEnrollPerDay, maxSendsPerDay: s.maxSendsPerDay, stopOnReply: s.stopOnReply,
  steps: s.steps.map(st => ({ k: st.id, id: st.id, channel: st.channel, delayMinutes: st.delayMinutes, subject: st.subject, body: st.body, format: st.format, designId: st.designId, variants: st.variants ?? [] })),
  triggers: s.triggers.map(t => ({ k: t.id, id: t.id, kind: t.kind, object: t.object, conditions: t.conditions, mode: t.mode, allowReenroll: t.allowReenroll, dealContacts: t.dealContacts, active: t.active })),
});

/** Empty means no limit; otherwise a whole number between 1 and 100,000. */
const limit = (v: string) => (v === '' ? null : Math.min(LIMITS.perDay, Math.max(1, Math.round(Number(v) || 1))));

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromTime = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const STATUS = { draft: 'Draft', active: 'On', paused: 'Paused', archived: 'Archived' } as const;
type Tab = 'steps' | 'triggers' | 'contacts' | 'settings';

export function SequenceEditor({ initial, senders, folders, hubspotConnected, workspace, fieldDefs, role, mode = 'hubspot' }: {
  initial: ServerSeq; senders: Sender[]; folders: { id: string; name: string }[]; hubspotConnected: boolean;
  workspace: { sendStartMins: number; sendEndMins: number; sendDays: string[]; timezone: string };
  fieldDefs: { scope: 'sender' | 'workspace'; key: string; label: string }[];
  role: 'owner' | 'admin' | 'member';
  mode?: 'hubspot' | 'firstword';
}) {
  const member = role === 'member';
  const known = useMemo(() => knownFields(fieldDefs), [fieldDefs]);
  const custom = useMemo(() => ({ senderFields: fieldDefs.filter(d => d.scope === 'sender'), workspaceFields: fieldDefs.filter(d => d.scope === 'workspace') }), [fieldDefs]);
  const router = useRouter();
  const [id] = useState(initial.id);
  const [state, setState] = useState<EState>(() => fromServer(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(strip(fromServer(initial))));
  const [tab, setTab] = useState<Tab>('steps');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [problems, setProblems] = useState<string[] | null>(null);
  const [conflict, setConflict] = useState(false);
  const [props, setProps] = useState<Props>({ contact: [], deal: [], loaded: !hubspotConnected, error: null });
  const [results, setResults] = useState<Record<string, VersionStats[]>>({});
  useEffect(() => { fetch(`/api/sequences/${id}/results`).then(r => (r.ok ? r.json() : { steps: {} })).then(d => setResults(d.steps)).catch(() => {}); }, [id]);

  const dirty = JSON.stringify(strip(state)) !== saved;
  const set = (patch: Partial<EState>) => { setState(s => ({ ...s, ...patch })); setMessage(null); setServerProblems(null); };

  useEffect(() => {
    if (!hubspotConnected) return;
    (async () => {
      const get = async (o: string) => { const r = await fetch(`/api/contact-properties?object=${o}`); if (!r.ok) throw new Error(); return (await r.json()).properties; };
      try { const [contact, deal] = await Promise.all([get('contact'), get('deal')]); setProps({ contact, deal, loaded: true, error: null }); }
      catch { setProps(p => ({ ...p, loaded: true, error: 'Couldn’t load HubSpot fields' })); }
    })();
  }, [hubspotConnected]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Once someone has tried to turn it on, keep the list of problems up to date as they fix them.
  const [serverProblems, setServerProblems] = useState<string[] | null>(null);
  const liveProblems = useMemo(() => (serverProblems ?? (problems ? readinessProblems(strip(state), known) : null)), [serverProblems, problems, state, known]);

  async function save(status: EState['status'] = state.status) {
    const next = { ...state, status };
    if (status === 'active') {
      const p = readinessProblems(strip(next), known);
      if (p.length) { setProblems(p); setMessage(null); return; }
    }
    setBusy(true); setMessage(null);
    const res = await fetch(`/api/sequences/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(strip(next)) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 409) { setConflict(true); return; }
    // The server also checks things the editor can't (e.g. the business address for
    // marketing emails), so always show its list when it refuses.
    if (res.status === 422) { setServerProblems(data.problems ?? ['This sequence can’t be turned on yet.']); return; }
    if (!res.ok) { if (data.problems?.length) setServerProblems(data.problems); else setMessage({ kind: 'error', text: 'Couldn’t save. Try again.' }); return; }
    const fresh = fromServer(data.sequence);
    setState(fresh); setSaved(JSON.stringify(strip(fresh))); setProblems(null); setServerProblems(null);
    setMessage({ kind: 'info', text: status !== state.status ? (status === 'active' ? 'Sequence is on.' : status === 'paused' ? 'Sequence paused. Contacts stay where they are.' : 'Saved.') : 'Saved.' });
    router.refresh();
  }

  /** How many contacts are in it right now, so the confirmation can say what will happen. */
  async function inSequence(): Promise<number> {
    const r = await fetch(`/api/sequences/${id}/contacts`);
    if (!r.ok) return 0;
    return ((await r.json()).contacts as { status: string }[]).filter(c => c.status === 'active' || c.status === 'paused').length;
  }

  async function remove() {
    const n = await inSequence();
    const who = n === 1 ? '1 contact is' : `${n} contacts are`;
    if (!confirm(n ? `${who} in this sequence. Deleting stops it for them, and they can join other sequences.\n\nDelete it?` : 'Delete this sequence?')) return;
    const res = await fetch(`/api/sequences/${id}`, { method: 'DELETE' });
    if (res.ok) { router.push('/app/sequences'); router.refresh(); }
  }

  async function pause() {
    const n = await inSequence();
    if (n && !confirm(`${n === 1 ? '1 contact' : `${n} contacts`} will wait in this sequence while it’s paused, and can’t join other sequences until it’s turned back on or they’re stopped.\n\nPause it?`)) return;
    save('paused');
  }

  const customHours = state.sendStartMins != null;
  const activeSenders = senders.filter(s => s.active);

  return (
    <main className="editor">
      <header className="editor-head">
        <div className="editor-title">
          <input className="title-input" aria-label="Sequence name" value={state.name} maxLength={120} onChange={e => set({ name: e.target.value })} />
          <span className={`badge badge-${state.status}`}>{STATUS[state.status]}</span>
          {dirty && <span className="hint">Unsaved changes</span>}
        </div>
        <div className="editor-actions">
          {member ? (state.status === 'draft' && <span className="hint">An owner or admin turns this on</span>) : state.status === 'active'
            ? <button type="button" className="btn btn-secondary btn-auto" disabled={busy} onClick={pause}>Pause</button>
            : state.status !== 'archived' && <button type="button" className="btn btn-secondary btn-auto" disabled={busy} onClick={() => save('active')}>Turn on</button>}
          <button type="button" className="btn btn-primary btn-auto" disabled={busy || !dirty || (member && initial.status !== 'draft')} onClick={() => save()}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </header>

      {member && initial.status !== 'draft' && <p className="notice notice-info" role="status">This sequence has been turned on, so only owners and admins can change it. You can still see its contacts and results.</p>}
      {conflict && <div className="notice notice-error" role="alert">
        Someone else saved this sequence after you opened it. Reload to see their version; your unsaved edits here will be lost.
        {' '}<button type="button" className="btn btn-quiet" onClick={() => location.reload()}>Reload</button>
      </div>}
      {message && <p className={`notice notice-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>{message.text}</p>}
      {liveProblems && liveProblems.length > 0 && (
        <div className="notice notice-error" role="alert">
          <strong>Fix these first:</strong>
          <ul>{liveProblems.map(p => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      <div className="tabs" role="tablist">
        {(['steps', 'triggers', 'contacts', 'settings'] as const).map(t => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {t === 'steps' ? `Steps (${state.steps.length})` : t === 'triggers' ? `Triggers (${state.triggers.length})` : t === 'contacts' ? 'Contacts' : 'Settings'}
          </button>
        ))}
      </div>

      {tab === 'steps' && <StepsEditor steps={state.steps} props={{ ...props, ...custom }} results={results} onChange={steps => set({ steps })} />}
      {tab === 'triggers' && <TriggersEditor mode={mode} triggers={state.triggers} props={props} hubspotConnected={hubspotConnected} onChange={triggers => set({ triggers })} />}
      {tab === 'contacts' && <ContactsTab sequenceId={id} stepCount={state.steps.length} />}
      {tab === 'settings' && (
        <div className="settings">
          <section className="card">
            <h2>Who sends it</h2>
            <fieldset className="choices-inline">
              <legend className="sr-only">Sender</legend>
              {mode === 'hubspot' && <label><input type="radio" checked={state.senderRule === 'deal_owner'} onChange={() => set({ senderRule: 'deal_owner' })} /> The deal owner</label>}
              <label><input type="radio" checked={state.senderRule === 'contact_owner'} onChange={() => set({ senderRule: 'contact_owner' })} /> The contact owner</label>
              <label><input type="radio" checked={state.senderRule === 'fixed'} onChange={() => set({ senderRule: 'fixed', fixedSenderId: state.fixedSenderId ?? activeSenders[0]?.id ?? null })} /> One person</label>
            </fieldset>
            {state.senderRule === 'fixed' && (
              <select className="input" aria-label="Sender" value={state.fixedSenderId ?? ''} onChange={e => set({ fixedSenderId: e.target.value || null })}>
                <option value="">Choose…</option>
                {activeSenders.map(s => <option key={s.id} value={s.id}>{s.name ? `${s.name} (${s.email})` : s.email}</option>)}
              </select>
            )}
            {activeSenders.length === 0 && <p className="hint">Connect HubSpot to import your team as senders.</p>}
          </section>

          <section className="card">
            <h2>When it sends</h2>
            <label className="check"><input type="checkbox" checked={!customHours}
              onChange={e => set(e.target.checked ? { sendStartMins: null, sendEndMins: null, sendDays: null } : { sendStartMins: workspace.sendStartMins, sendEndMins: workspace.sendEndMins, sendDays: workspace.sendDays as EState['sendDays'] })} />
              {' '}Use workspace hours ({toTime(workspace.sendStartMins)}–{toTime(workspace.sendEndMins)}, {workspace.sendDays.join(', ')})</label>
            {customHours && (
              <>
                <div className="row-inline">
                  <label>From <input className="input input-sm" type="time" value={toTime(state.sendStartMins!)} onChange={e => set({ sendStartMins: fromTime(e.target.value) })} /></label>
                  <label>to <input className="input input-sm" type="time" value={toTime(state.sendEndMins ?? 1080)} onChange={e => set({ sendEndMins: fromTime(e.target.value) })} /></label>
                </div>
                <div className="day-toggles" role="group" aria-label="Sending days">
                  {DAYS.map(d => {
                    const on = state.sendDays?.includes(d) ?? false;
                    return <button key={d} type="button" aria-pressed={on} className={on ? 'on' : ''}
                      onClick={() => set({ sendDays: DAYS.filter(x => (x === d ? !on : state.sendDays?.includes(x))) })}>{d}</button>;
                  })}
                </div>
              </>
            )}
            <p className="hint">Times are in each contact’s own timezone when HubSpot has it, otherwise {workspace.timezone}.</p>
          </section>

          <section className="card">
            <h2>Limits</h2>
            <div className="row-inline">
              <label>Enroll at most <input className="input input-sm input-num" type="number" min={1} max={LIMITS.perDay} placeholder="No limit" value={state.maxEnrollPerDay ?? ''}
                onChange={e => set({ maxEnrollPerDay: limit(e.target.value) })} /> new contacts a day</label>
            </div>
            <div className="row-inline">
              <label>Send at most <input className="input input-sm input-num" type="number" min={1} max={LIMITS.perDay} placeholder="No limit" value={state.maxSendsPerDay ?? ''}
                onChange={e => set({ maxSendsPerDay: limit(e.target.value) })} /> messages a day</label>
            </div>
            <p className="hint">Workspace limits per sender still apply. Contacts over the limit wait for the next day.</p>
            <label className="check"><input type="checkbox" checked={state.stopOnReply} onChange={e => set({ stopOnReply: e.target.checked })} /> Stop for a contact as soon as they reply</label>
          </section>

          <section className="card">
            <h2>Folder</h2>
            <select className="input" aria-label="Folder" value={state.folderId ?? ''} onChange={e => set({ folderId: e.target.value || null })}>
              <option value="">No folder</option>
              {folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </section>

          <section className="card card-danger">
            <h2>Delete sequence</h2>
            <p className="hint">Stops the sequence for everyone in it. If it has already sent emails, it’s archived so reports keep its history.</p>
            <button type="button" className="btn btn-secondary btn-auto" onClick={remove}>Delete sequence</button>
          </section>
        </div>
      )}
    </main>
  );
}

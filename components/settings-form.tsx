'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { DAYS } from '@/lib/sequences/rules';

type S = {
  brandName: string | null; postalAddress: string | null; defaultTimezone: string; sendStartMins: number; sendEndMins: number;
  sendDays: string[]; emailsPerSenderPerDay: number; textsPerNumberPerDay: number; warmupEnabled: boolean; notificationEmail: string | null;
};
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromTime = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };

export function SettingsForm({ initial, canEdit, ceilings }: { initial: S; canEdit: boolean; ceilings: { emailsPerSenderPerDay: number; textsPerNumberPerDay: number } }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'info' | 'error'; text: string; list?: string[] } | null>(null);
  const zones = useMemo(() => (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [initial.defaultTimezone], [initial.defaultTimezone]);
  const set = (p: Partial<S>) => { setS(x => ({ ...x, ...p })); setMsg(null); };
  const dirty = JSON.stringify(s) !== saved;
  const num = (v: string, max: number) => Math.min(max, Math.max(1, Math.round(Number(v) || 1)));

  async function save() {
    setBusy(true);
    const res = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg({ kind: 'error', text: 'Fix these to save:', list: d.problems ?? ['Couldn’t save. Try again.'] }); return; }
    setSaved(JSON.stringify(s)); setMsg({ kind: 'info', text: 'Settings saved.' }); router.refresh();
  }

  return (
    <main className="page">
      <header className="page-head">
        <div><h1>Settings</h1><p>{canEdit ? 'These apply to every sequence unless a sequence sets its own.' : 'Only workspace owners and admins can change these.'}</p></div>
        {canEdit && <button type="button" className="btn btn-primary btn-auto" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>}
      </header>
      {msg && <div className={`notice notice-${msg.kind}`} role={msg.kind === 'error' ? 'alert' : 'status'}>{msg.text}{msg.list && <ul>{msg.list.map(p => <li key={p}>{p}</li>)}</ul>}</div>}
      <fieldset className="settings" disabled={!canEdit} style={{ border: 0, padding: 0, margin: 0 }}>
        <section className="card">
          <h2>Business details</h2>
          <div className="field"><label htmlFor="brand">Business name</label>
            <input id="brand" className="input" maxLength={120} value={s.brandName ?? ''} onChange={e => set({ brandName: e.target.value || null })} /></div>
          <div className="field"><label htmlFor="addr">Business postal address</label>
            <textarea id="addr" className="input textarea" rows={3} maxLength={300} value={s.postalAddress ?? ''} onChange={e => set({ postalAddress: e.target.value || null })} />
            <span className="hint">Shown at the bottom of every marketing email. US law (CAN-SPAM) requires it, so marketing steps can’t turn on without it.</span></div>
        </section>
        <section className="card">
          <h2>Sending hours</h2>
          <div className="field"><label htmlFor="tz">Default timezone</label>
            <select id="tz" className="input" value={s.defaultTimezone} onChange={e => set({ defaultTimezone: e.target.value })}>
              {zones.map(z => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
            </select>
            <span className="hint">Used when HubSpot doesn’t have the contact’s timezone.</span></div>
          <div className="row-inline">
            <label>From <input className="input input-sm" type="time" value={toTime(s.sendStartMins)} onChange={e => set({ sendStartMins: fromTime(e.target.value) })} /></label>
            <label>to <input className="input input-sm" type="time" value={toTime(s.sendEndMins)} onChange={e => set({ sendEndMins: fromTime(e.target.value) })} /></label>
          </div>
          <div className="day-toggles" role="group" aria-label="Sending days">
            {DAYS.map(d => { const on = s.sendDays.includes(d); return <button key={d} type="button" aria-pressed={on} className={on ? 'on' : ''}
              onClick={() => set({ sendDays: DAYS.filter(x => (x === d ? !on : s.sendDays.includes(x))) })}>{d}</button>; })}
          </div>
        </section>
        <section className="card">
          <h2>Sending limits</h2>
          <div className="row-inline"><label>Each sender emails at most <input className="input input-sm input-num" type="number" min={1} max={ceilings.emailsPerSenderPerDay}
            value={s.emailsPerSenderPerDay} onChange={e => set({ emailsPerSenderPerDay: num(e.target.value, ceilings.emailsPerSenderPerDay) })} /> people a day</label></div>
          <div className="row-inline"><label>Each number texts at most <input className="input input-sm input-num" type="number" min={1} max={ceilings.textsPerNumberPerDay}
            value={s.textsPerNumberPerDay} onChange={e => set({ textsPerNumberPerDay: num(e.target.value, ceilings.textsPerNumberPerDay) })} /> people a day</label></div>
          <p className="hint">Up to {ceilings.emailsPerSenderPerDay.toLocaleString()} emails and {ceilings.textsPerNumberPerDay.toLocaleString()} texts a day, to protect your accounts with Google and your carrier. Messages over the limit wait for the next day.</p>
          <label className="check"><input type="checkbox" checked={s.warmupEnabled} onChange={e => set({ warmupEnabled: e.target.checked })} />
            {' '}Start new mailboxes slowly (25 emails on the first day, doubling each day up to the limit)</label>
        </section>
        <section className="card">
          <h2>Notifications</h2>
          <div className="field"><label htmlFor="notify">Send problems to</label>
            <input id="notify" className="input" type="email" maxLength={200} value={s.notificationEmail ?? ''} onChange={e => set({ notificationEmail: e.target.value || null })} />
            <span className="hint">For example, when HubSpot or a mailbox needs reconnecting.</span></div>
        </section>
      </fieldset>
    </main>
  );
}

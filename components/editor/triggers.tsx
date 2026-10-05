'use client';
import { useState } from 'react';
import { LIMITS, NO_VALUE } from '@/lib/sequences/rules';
import { newKey, type ETrigger, type Props, type Property } from './types';

/** Firstword mode's "anyone new who's added" (see lib/contacts/source.ts ADDED). */
const ADDED = '__added';

type Cond = ETrigger['conditions'][number][number];
type Op = Cond['operator'];

const OP_LABEL: Record<Op, string> = {
  eq: 'is', neq: 'is not', contains: 'contains', known: 'has any value', unknown: 'is empty',
  gt: 'is more than', lt: 'is less than', before: 'is before', after: 'is after',
};
function opsFor(p?: Property): Op[] {
  if (!p) return ['eq', 'neq', 'contains', 'known', 'unknown'];
  if (p.type === 'enumeration' || p.type === 'bool') return ['eq', 'neq', 'known', 'unknown'];
  if (p.type === 'number') return ['eq', 'neq', 'gt', 'lt', 'known', 'unknown'];
  if (p.type === 'date' || p.type === 'datetime') return ['before', 'after', 'known', 'unknown'];
  return ['eq', 'neq', 'contains', 'known', 'unknown'];
}
const blankCond = (): Cond => ({ property: '', operator: 'eq', value: '' });

export function TriggersEditor({ triggers, onChange, props, hubspotConnected, mode = 'hubspot' }: {
  triggers: ETrigger[]; onChange: (t: ETrigger[]) => void; props: Props; hubspotConnected: boolean; mode?: 'hubspot' | 'firstword';
}) {
  const sheet = mode === 'firstword';
  const update = (k: string, patch: Partial<ETrigger>) => onChange(triggers.map(t => (t.k === k ? { ...t, ...patch } : t)));
  const add = (kind: 'start' | 'stop') => onChange([...triggers, {
    k: newKey(), kind, object: 'contact', conditions: [[blankCond()]], mode: 'new_only', allowReenroll: false, dealContacts: 'primary', active: true,
  }]);
  const list = (kind: 'start' | 'stop') => triggers.filter(t => t.kind === kind);

  return (
    <div className="triggers">
      {!hubspotConnected && <p className="notice notice-info">Choose where your customer data comes from on the Home page to pick fields and check matches.</p>}
      {sheet && (
        <div className="card tip">
          <strong>Using a spreadsheet?</strong>
          <p>Pick <strong>Anyone new who’s added</strong> to start everyone you add from now on. Or use a column as a switch: add a column like <strong>Status</strong> to your spreadsheet, set <strong>Start when Status is Quoted</strong> here and <strong>Stop when Status is Booked</strong>. Each time you upload the sheet again, anyone you’ve changed to Quoted starts this sequence, and anyone marked Booked stops.</p>
        </div>
      )}
      <section className="trigger-section">
        <header><h2>Start when</h2><p>Contacts who match any of these join the sequence.</p></header>
        {sheet && !list('start').some(t => t.conditions.flat().some(c => c.property === ADDED)) && (
          <button type="button" className="btn btn-secondary btn-auto" disabled={triggers.length >= LIMITS.triggers} onClick={() => onChange([...triggers, {
            k: newKey(), kind: 'start', object: 'contact', conditions: [[{ property: ADDED, operator: 'known' }]], mode: 'new_only', allowReenroll: false, dealContacts: 'primary', active: true,
          }])}>+ Anyone new who’s added</button>
        )}
        {list('start').map(t => <TriggerCard key={t.k} sheet={sheet} t={t} props={props} hubspotConnected={hubspotConnected}
          onChange={p => update(t.k, p)} onRemove={() => onChange(triggers.filter(x => x.k !== t.k))} />)}
        {list('start').length === 0 && <p className="hint">No start triggers. Contacts can still be added through the API.</p>}
        <button type="button" className="btn btn-secondary btn-auto" disabled={triggers.length >= LIMITS.triggers} onClick={() => add('start')}>+ Start trigger</button>
      </section>
      <section className="trigger-section">
        <header><h2>Stop when</h2><p>Contacts who match any of these leave the sequence before the last step. Replies stop it too, unless you switch that off in Settings.</p></header>
        {list('stop').map(t => <TriggerCard key={t.k} sheet={sheet} t={t} props={props} hubspotConnected={hubspotConnected}
          onChange={p => update(t.k, p)} onRemove={() => onChange(triggers.filter(x => x.k !== t.k))} />)}
        <button type="button" className="btn btn-secondary btn-auto" disabled={triggers.length >= LIMITS.triggers} onClick={() => add('stop')}>+ Stop trigger</button>
      </section>
    </div>
  );
}

function TriggerCard({ t, props, hubspotConnected, onChange, onRemove, sheet = false }: {
  t: ETrigger; props: Props; hubspotConnected: boolean; sheet?: boolean; onChange: (p: Partial<ETrigger>) => void; onRemove: () => void;
}) {
  const [count, setCount] = useState<{ n?: number; error?: string; busy?: boolean }>({});
  const list = t.object === 'contact' ? props.contact : props.deal;
  const byName = new Map(list.map(p => [p.name, p]));
  const total = t.conditions.flat().length;
  const noun = t.object === 'contact' ? 'contacts' : 'deals';

  const setGroups = (conditions: ETrigger['conditions']) => { onChange({ conditions }); setCount({}); };
  const setCond = (g: number, c: number, patch: Partial<Cond>) =>
    setGroups(t.conditions.map((grp, gi) => gi !== g ? grp : grp.map((x, ci) => (ci === c ? { ...x, ...patch } : x))));
  const removeCond = (g: number, c: number) => {
    const next = t.conditions.map((grp, gi) => (gi === g ? grp.filter((_, ci) => ci !== c) : grp)).filter(grp => grp.length > 0);
    setGroups(next.length ? next : [[blankCond()]]);
  };

  async function check() {
    setCount({ busy: true });
    const res = await fetch('/api/contact-match-count', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ object: t.object, conditions: t.conditions }) });
    const data = await res.json().catch(() => ({}));
    setCount(res.ok ? { n: data.count } : { error: data.problems?.[0] ?? 'Couldn’t check with HubSpot. Fill in every condition, then try again.' });
  }

  return (
    <article className="card trigger-card">
      <header className="trigger-top">
        <label className="inline-field">
          {sheet ? <span>{t.kind === 'start' ? 'When a contact matches' : 'When the contact matches'}</span> : <>
          <span>{t.kind === 'start' ? 'When a' : 'When the'}</span>
          <select className="input input-sm" value={t.object} onChange={e => { onChange({ object: e.target.value as ETrigger['object'], conditions: [[blankCond()]] }); setCount({}); }}>
            <option value="contact">contact</option><option value="deal">deal</option>
          </select>
          <span>matches</span></>}
        </label>
        <button type="button" className="icon-btn" onClick={onRemove} aria-label="Remove trigger">✕</button>
      </header>

      {t.conditions.map((grp, g) => (
        <div key={g}>
          {g > 0 && <div className="or">or</div>}
          <div className="cond-group">
            {grp.map((c, ci) => {
              const prop = byName.get(c.property);
              const ops = opsFor(prop);
              return (
                c.property === ADDED ? (
                  <div className="cond-row" key={ci}>
                    {ci > 0 && <span className="cond-and">and</span>}
                    <span className="badge badge-active">Anyone new who’s added</span>
                    <span className="hint">from now on, by any upload or by hand</span>
                    <button type="button" className="icon-btn" onClick={() => removeCond(g, ci)} aria-label="Remove condition">✕</button>
                  </div>
                ) :
                <div className="cond-row" key={ci}>
                  {ci > 0 && <span className="cond-and">and</span>}
                  {list.length > 0 ? (
                    <select className="input input-sm" aria-label="Property" value={c.property}
                      onChange={e => { const p = byName.get(e.target.value); setCond(g, ci, { property: e.target.value, operator: opsFor(p)[0]!, value: '' }); }}>
                      <option value="">Choose a property…</option>
                      {c.property && !prop && <option value={c.property}>{c.property}</option>}
                      {list.map(p => <option key={p.name} value={p.name}>{p.label}</option>)}
                    </select>
                  ) : (
                    <input className="input input-sm" aria-label="Property name" placeholder="HubSpot property name" value={c.property}
                      onChange={e => setCond(g, ci, { property: e.target.value.trim() })} />
                  )}
                  <select className="input input-sm" aria-label="Condition" value={ops.includes(c.operator) ? c.operator : ops[0]}
                    onChange={e => setCond(g, ci, { operator: e.target.value as Op, ...(NO_VALUE.has(e.target.value) ? { value: undefined } : {}) })}>
                    {ops.map(o => <option key={o} value={o}>{OP_LABEL[o]}</option>)}
                  </select>
                  {!NO_VALUE.has(c.operator) && <ValueInput prop={prop} op={c.operator} value={c.value} onChange={value => setCond(g, ci, { value })} />}
                  <button type="button" className="icon-btn" onClick={() => removeCond(g, ci)} aria-label="Remove condition">✕</button>
                </div>
              );
            })}
            <button type="button" className="btn btn-quiet" disabled={grp.length >= LIMITS.perGroup || total >= LIMITS.total}
              onClick={() => setGroups(t.conditions.map((x, gi) => (gi === g ? [...x, blankCond()] : x)))}>+ And</button>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-quiet" disabled={t.conditions.length >= LIMITS.groups || total >= LIMITS.total}
        onClick={() => setGroups([...t.conditions, [blankCond()]])}>+ Or</button>

      <footer className="trigger-foot">
        <div className="match">
          <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!hubspotConnected || count.busy} onClick={check}>
            {count.busy ? 'Checking…' : 'Check matches'}
          </button>
          {count.n !== undefined && <span>{count.n.toLocaleString()} {noun} match right now.</span>}
          {count.error && <span className="text-error">{count.error}</span>}
        </div>

        {t.object === 'deal' && (
          <fieldset className="choices-inline">
            <legend>{t.kind === 'start' ? 'Enroll' : 'Stop for'}</legend>
            <label><input type="radio" checked={t.dealContacts === 'primary'} onChange={() => onChange({ dealContacts: 'primary' })} /> the deal’s primary contact</label>
            <label><input type="radio" checked={t.dealContacts === 'all'} onChange={() => onChange({ dealContacts: 'all' })} /> every contact on the deal</label>
          </fieldset>
        )}

        {t.kind === 'start' && (
          <>
            <fieldset className="choices-inline">
              <legend>Who joins when you turn this on</legend>
              <label><input type="radio" checked={t.mode === 'new_only'} onChange={() => onChange({ mode: 'new_only' })} /> only {noun} that match from now on</label>
              <label><input type="radio" checked={t.mode === 'include_existing'} onChange={() => onChange({ mode: 'include_existing' })} />
                {' '}also everyone who matches now{count.n !== undefined ? ` (${count.n.toLocaleString()} ${noun})` : ''}</label>
            </fieldset>
            <label className="check"><input type="checkbox" checked={t.allowReenroll} onChange={e => onChange({ allowReenroll: e.target.checked })} />
              {' '}Let a contact go through this sequence again if they match again later</label>
            {t.allowReenroll && <p className="hint">They re-enter only when one of these conditions’ properties changes after they last entered, and never while they’re still in the sequence.</p>}
          </>
        )}
      </footer>
    </article>
  );
}

function ValueInput({ prop, op, value, onChange }: { prop?: Property; op: Op; value: Cond['value']; onChange: (v: string | number) => void }) {
  const v = value ?? '';
  if (prop?.options?.length) {
    return (
      <select className="input input-sm" aria-label="Value" value={String(v)} onChange={e => onChange(e.target.value)}>
        <option value="">Choose…</option>
        {prop.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  if (op === 'before' || op === 'after') return <input className="input input-sm" type="date" aria-label="Date" value={String(v)} onChange={e => onChange(e.target.value)} />;
  if (prop?.type === 'number') return <input className="input input-sm" type="number" aria-label="Value" value={String(v)} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} />;
  return <input className="input input-sm" aria-label="Value" value={String(v)} maxLength={500} onChange={e => onChange(e.target.value)} />;
}

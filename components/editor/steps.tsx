'use client';
import { useRef, useState } from 'react';
import { LIMITS, smsSegments, SENDER_FIELDS } from '@/lib/sequences/rules';
import { newKey, type EStep, type Props } from './types';
import { DesignPanel } from './design-panel';
import { NEXT_KEYS, newVersion, VersionResults, VersionTabs, type VersionStats } from './ab';

const UNITS = [{ label: 'days', m: 1440 }, { label: 'hours', m: 60 }, { label: 'minutes', m: 1 }] as const;
function splitDelay(mins: number) {
  const u = UNITS.find(u => mins % u.m === 0 && mins >= u.m) ?? UNITS[2];
  return { n: mins / u.m, unit: u.m };
}
type Kind = 'email' | 'marketing' | 'sms';
const KIND = { email: { channel: 'email', format: 'plain' }, marketing: { channel: 'email', format: 'design' }, sms: { channel: 'sms', format: 'plain' } } as const;
const KIND_LABEL: Record<Kind, string> = { email: 'Email', marketing: 'Marketing', sms: 'Text' };
const kindOf = (s: EStep): Kind => (s.channel === 'sms' ? 'sms' : s.format === 'design' ? 'marketing' : 'email');

const MAX_WAIT = LIMITS.waitDays * 1440;
const SENDER_LABELS: Record<string, string> = { first_name: 'First name', name: 'Full name', email: 'Email', booking_link: 'Booking link' };

export function StepsEditor({ steps, onChange, props, results }: { steps: EStep[]; onChange: (s: EStep[]) => void; props: Props; results: Record<string, VersionStats[]> }) {
  const update = (i: number, patch: Partial<EStep>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => { const n = [...steps]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; onChange(n); };
  const add = (kind: Kind) => onChange([...steps, { k: newKey(), ...KIND[kind], delayMinutes: steps.length ? 1440 : 0, subject: kind === 'sms' ? null : '', body: '', designId: null, variants: [] }]);

  return (
    <div className="steps">
      {steps.length === 0 && <div className="empty"><h2>No steps yet</h2><p>Add an email or a text to start.</p></div>}
      <ol className="step-list">
        {steps.map((s, i) => (
          <li key={s.k} className="step">
            <StepCard step={s} index={i} count={steps.length} props={props} stats={s.id ? results[s.id] ?? [] : []}
              onChange={p => update(i, p)} onMove={d => move(i, d)} onRemove={() => onChange(steps.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ol>
      <div className="step-add">
        <button type="button" className="btn btn-secondary btn-auto" onClick={() => add('email')}>+ Email</button>
        <button type="button" className="btn btn-secondary btn-auto" onClick={() => add('marketing')}>+ Marketing email</button>
        <button type="button" className="btn btn-secondary btn-auto" onClick={() => add('sms')}>+ Text</button>
      </div>
    </div>
  );
}

function StepCard({ step, index, count, props, stats, onChange, onMove, onRemove }: {
  step: EStep; index: number; count: number; props: Props; stats: VersionStats[];
  onChange: (p: Partial<EStep>) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
}) {
  const [sendingTest, setSendingTest] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastFocus = useRef<'subject' | 'body'>('body');
  const { n, unit } = splitDelay(step.delayMinutes);
  const kind = kindOf(step);
  const [active, setActive] = useState('A');
  const current = step.variants.find(v => v.key === active);
  const ver = current ?? { key: 'A', subject: step.subject, body: step.body, designId: step.designId };
  const setVer = (p: { subject?: string | null; body?: string; designId?: string | null }) =>
    current ? onChange({ variants: step.variants.map(v => (v.key === active ? { ...v, ...p } : v)) }) : onChange(p);
  const testing = step.variants.length > 0;
  function addVersion() {
    const key = NEXT_KEYS.find(k => !step.variants.some(v => v.key === k));
    if (!key) return;
    onChange({ variants: [...step.variants, newVersion(step, key)] }); setActive(key);
  }
  function removeVersion(k: string) {
    if (!confirm(`Remove version ${k}? Contacts already sent it keep their results in reports.`)) return;
    onChange({ variants: step.variants.filter(v => v.key !== k) }); setActive('A');
  }
  function keep(k: string) {
    if (!confirm(`Use version ${k} for everyone from now on? This ends the test. Results so far stay in Reports.`)) return;
    const v = k === 'A' ? null : step.variants.find(x => x.key === k);
    onChange({ ...(v ? { subject: v.subject, body: v.body, designId: v.designId } : {}), variants: [] }); setActive('A');
  }
  const sms = kind === 'sms' ? smsSegments(ver.body) : null;
  const id = `step-${step.k}`;

  function insert(token: string) {
    const target = lastFocus.current === 'subject' && step.channel === 'email' ? subjectRef.current : bodyRef.current;
    const field = lastFocus.current === 'subject' && step.channel === 'email' ? 'subject' : 'body';
    const value = (field === 'subject' ? ver.subject : ver.body) ?? '';
    const start = target?.selectionStart ?? value.length;
    const end = target?.selectionEnd ?? value.length;
    setVer({ [field]: value.slice(0, start) + token + value.slice(end) });
    requestAnimationFrame(() => { target?.focus(); target?.setSelectionRange(start + token.length, start + token.length); });
  }

  return (
    <article className="card step-card" aria-labelledby={`${id}-title`}>
      <header className="step-top">
        <span className="step-num" aria-hidden="true">{index + 1}</span>
        <h3 id={`${id}-title`} className="sr-only">Step {index + 1}: {KIND_LABEL[kind]}</h3>
        <div className="seg" role="radiogroup" aria-label={`Step ${index + 1} type`}>
          {(['email', 'marketing', 'sms'] as const).map(k => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''}
              onClick={() => onChange({ ...KIND[k], subject: k === 'sms' ? null : step.subject ?? '' })}>{KIND_LABEL[k]}</button>
          ))}
        </div>
        <div className="step-tools">
          <button type="button" className="icon-btn" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move step ${index + 1} up`}>↑</button>
          <button type="button" className="icon-btn" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move step ${index + 1} down`}>↓</button>
          <button type="button" className="icon-btn" onClick={() => { if (confirm(`Remove step ${index + 1}?`)) onRemove(); }} aria-label={`Remove step ${index + 1}`}>✕</button>
        </div>
      </header>

      <div className="step-wait">
        <label htmlFor={`${id}-wait`}>{index === 0 ? 'Send' : 'Wait'}</label>
        <input id={`${id}-wait`} className="input input-sm input-num" type="number" min={0} max={MAX_WAIT / unit} value={n}
          onChange={e => onChange({ delayMinutes: Math.min(MAX_WAIT, Math.max(0, Math.round(Number(e.target.value) || 0)) * unit) })} />
        <select className="input input-sm" value={unit} aria-label="Unit" onChange={e => onChange({ delayMinutes: Math.min(MAX_WAIT, n * Number(e.target.value)) })}>
          {UNITS.map(u => <option key={u.m} value={u.m}>{u.label}</option>)}
        </select>
        <span className="hint">{index === 0 ? 'after the contact enters the sequence' : 'after the previous step'}</span>
      </div>

      {testing && stats.some(r => r.sent > 0) && <VersionResults step={step} stats={stats} onKeep={keep} />}
      {testing && <VersionTabs step={step} active={active} onPick={setActive} onAdd={addVersion} onRemove={removeVersion} />}
      {step.channel === 'email' && (
        <div className="field">
          <label htmlFor={`${id}-subject`}>Subject</label>
          <input id={`${id}-subject`} ref={subjectRef} className="input" value={ver.subject ?? ''} maxLength={200}
            onFocus={() => (lastFocus.current = 'subject')} onChange={e => setVer({ subject: e.target.value })} />
        </div>
      )}
      {kind === 'marketing' ? <DesignPanel key={active} designId={ver.designId} onChange={designId => setVer({ designId })} /> : <div className="field">
        <label htmlFor={`${id}-body`}>Message</label>
        <textarea id={`${id}-body`} ref={bodyRef} className="input textarea" rows={step.channel === 'email' ? 8 : 4} value={ver.body}
          onFocus={() => (lastFocus.current = 'body')} onChange={e => setVer({ body: e.target.value })} />
      </div>}

      <footer className="step-foot">
        {kind === 'marketing' ? <span className="hint">Add fields to the design in the builder. The subject can use fields too.</span> : null}
        <FieldPicker props={props} onPick={insert} />
        {step.channel === 'email' && <button type="button" className="btn btn-quiet" disabled={sendingTest} onClick={async () => {
          setSendingTest(true); setTestMsg(null);
          const r = await fetch('/api/sequences/test', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ format: kind === 'marketing' ? 'design' : 'text', subject: ver.subject ?? '', body: ver.body ?? '', designId: ver.designId ?? null }) });
          const d = await r.json().catch(() => ({}));
          setSendingTest(false);
          setTestMsg(r.ok ? { ok: true, text: `Test sent to ${d.to} from ${d.from}, filled in as ${d.sample}.` } : { ok: false, text: d.problems?.[0] ?? 'Couldn’t send the test.' });
        }}>{sendingTest ? 'Sending…' : 'Send test to me'}</button>}
        {!testing && <button type="button" className="btn btn-quiet ab-start" onClick={addVersion}>+ A/B test</button>}
        {sms && <span className={`hint ${sms.chars > 1600 ? 'text-error' : ''}`}>
          {sms.chars} characters, {sms.segments} {sms.segments === 1 ? 'text' : 'texts'}{sms.unicode ? ' (emoji or special characters use more)' : ''}
        </span>}
      </footer>
      {testMsg && <p className={`notice ${testMsg.ok ? 'notice-info' : 'notice-error'}`} role={testMsg.ok ? 'status' : 'alert'}>{testMsg.text}</p>}
    </article>
  );
}

function FieldPicker({ props, onPick }: { props: Props; onPick: (token: string) => void }) {
  return (
    <select className="input input-sm picker" value="" aria-label="Insert field"
      onChange={e => { if (e.target.value) onPick(`{{${e.target.value}}}`); }}>
      <option value="">Insert field…</option>
      <optgroup label="Sender">
        {SENDER_FIELDS.map(f => <option key={f} value={`sender.${f}`}>{SENDER_LABELS[f]}</option>)}
        {props.senderFields?.map(f => <option key={f.key} value={`sender.${f.key}`}>{f.label}</option>)}
      </optgroup>
      {!!props.workspaceFields?.length && <optgroup label="Workspace">
        {props.workspaceFields.map(f => <option key={f.key} value={`workspace.${f.key}`}>{f.label}</option>)}
      </optgroup>}
      {props.contact.length > 0 && <optgroup label="Contact">
        {props.contact.map(p => <option key={p.name} value={`contact.${p.name}`}>{p.label}</option>)}
      </optgroup>}
      {props.deal.length > 0 && <optgroup label="Deal">
        {props.deal.map(p => <option key={p.name} value={`deal.${p.name}`}>{p.label}</option>)}
      </optgroup>}
      {!props.loaded && <option disabled>Loading HubSpot fields…</option>}
      {props.error && <option disabled>{props.error}</option>}
    </select>
  );
}

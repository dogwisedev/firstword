'use client';
import { useRef } from 'react';
import { LIMITS, smsSegments, SENDER_FIELDS } from '@/lib/sequences/rules';
import { newKey, type EStep, type Props } from './types';
import { DesignPanel } from './design-panel';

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

export function StepsEditor({ steps, onChange, props }: { steps: EStep[]; onChange: (s: EStep[]) => void; props: Props }) {
  const update = (i: number, patch: Partial<EStep>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => { const n = [...steps]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; onChange(n); };
  const add = (kind: Kind) => onChange([...steps, { k: newKey(), ...KIND[kind], delayMinutes: steps.length ? 1440 : 0, subject: kind === 'sms' ? null : '', body: '', designId: null }]);

  return (
    <div className="steps">
      {steps.length === 0 && <div className="empty"><h2>No steps yet</h2><p>Add an email or a text to start.</p></div>}
      <ol className="step-list">
        {steps.map((s, i) => (
          <li key={s.k} className="step">
            <StepCard step={s} index={i} count={steps.length} props={props}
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

function StepCard({ step, index, count, props, onChange, onMove, onRemove }: {
  step: EStep; index: number; count: number; props: Props;
  onChange: (p: Partial<EStep>) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
}) {
  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastFocus = useRef<'subject' | 'body'>('body');
  const { n, unit } = splitDelay(step.delayMinutes);
  const kind = kindOf(step);
  const sms = kind === 'sms' ? smsSegments(step.body) : null;
  const id = `step-${step.k}`;

  function insert(token: string) {
    const target = lastFocus.current === 'subject' && step.channel === 'email' ? subjectRef.current : bodyRef.current;
    const field = lastFocus.current === 'subject' && step.channel === 'email' ? 'subject' : 'body';
    const value = (field === 'subject' ? step.subject : step.body) ?? '';
    const start = target?.selectionStart ?? value.length;
    const end = target?.selectionEnd ?? value.length;
    onChange({ [field]: value.slice(0, start) + token + value.slice(end) } as Partial<EStep>);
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

      {step.channel === 'email' && (
        <div className="field">
          <label htmlFor={`${id}-subject`}>Subject</label>
          <input id={`${id}-subject`} ref={subjectRef} className="input" value={step.subject ?? ''} maxLength={200}
            onFocus={() => (lastFocus.current = 'subject')} onChange={e => onChange({ subject: e.target.value })} />
        </div>
      )}
      {kind === 'marketing' ? <DesignPanel designId={step.designId} onChange={designId => onChange({ designId })} /> : <div className="field">
        <label htmlFor={`${id}-body`}>Message</label>
        <textarea id={`${id}-body`} ref={bodyRef} className="input textarea" rows={step.channel === 'email' ? 8 : 4} value={step.body}
          onFocus={() => (lastFocus.current = 'body')} onChange={e => onChange({ body: e.target.value })} />
      </div>}

      <footer className="step-foot">
        {kind === 'marketing' ? <span className="hint">Add fields to the design in the builder. The subject can use fields too.</span> : null}
        <FieldPicker props={props} onPick={insert} />
        {sms && <span className={`hint ${sms.chars > 1600 ? 'text-error' : ''}`}>
          {sms.chars} characters, {sms.segments} {sms.segments === 1 ? 'text' : 'texts'}{sms.unicode ? ' (emoji or special characters use more)' : ''}
        </span>}
      </footer>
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
      </optgroup>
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

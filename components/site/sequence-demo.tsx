'use client';
// The sequence demo: what starts it, the steps, each message, and what happens on a reply.
import { useState } from 'react';

type Step = { kind: 'Email' | 'Text' | 'Marketing email'; when: string; title: string; body: string; ab?: { b: string; lead: string } };
const STEPS: Step[] = [
  { kind: 'Email', when: 'Right away', title: 'Thanks for reaching out, Dana', ab: { b: 'Your kitchen quote, Dana', lead: 'Version B is leading: 31% replied, against 22%' },
    body: 'Hi Dana, thanks for getting in touch about your kitchen. Here’s how our quotes work, and a link to book a visit at a time that suits you. Sam' },
  { kind: 'Text', when: '10 minutes later', title: 'From your business number', body: 'Hi Dana, it’s Sam at Atlas. Just sent you an email about your kitchen. Want to pick a time to come and see it?' },
  { kind: 'Email', when: 'Day 2, 9:00 am in her time zone', title: 'A few kitchens we’ve loved', body: 'Hi Dana, in case it helps you picture it, here are three recent kitchens, from a tight galley to a full open-plan rebuild.' },
  { kind: 'Marketing email', when: 'Day 5', title: 'Spring design consultations', body: 'Your designed email from the builder, with Dana’s name filled in and the unsubscribe footer added for you.' },
  { kind: 'Text', when: 'Day 8', title: 'From your business number', body: 'Hi Dana, still thinking it over? Happy to answer any questions, no pressure at all. Sam' },
];
const REPLY_AFTER = 2;   // Dana replies after the day 2 email

export function SequenceDemo() {
  const [sel, setSel] = useState(0);
  const [replied, setReplied] = useState(false);
  const [version, setVersion] = useState<'A' | 'B'>('A');
  const s = STEPS[sel]!;
  const skipped = (i: number) => replied && i > REPLY_AFTER;
  return (
    <div className="sq">
      <div className="sq-plan">
        <div className="sq-rule"><span>Starts when</span><strong>A new enquiry arrives, or Status changes to Quoted</strong></div>
        <ol className="sq-steps">
          {STEPS.map((st, i) => (
            <li key={i} className={`${sel === i ? 'on' : ''}${skipped(i) ? ' skipped' : ''}`}>
              {replied && i === REPLY_AFTER + 1 && <div className="sq-stop">Dana replied: “Can you come Thursday?” Follow-up stopped.</div>}
              <button type="button" onClick={() => setSel(i)} aria-pressed={sel === i}>
                <span className={`sq-kind k-${st.kind === 'Text' ? 'text' : 'mail'}`}>{st.kind}</span>
                <span className="sq-when">{skipped(i) ? 'Skipped, she replied' : st.when}</span>
                {st.ab && <span className="sq-ab">A/B</span>}
              </button>
            </li>
          ))}
        </ol>
        <div className="sq-rule"><span>Stops when</span><strong>They reply, book, or unsubscribe</strong></div>
        <button type="button" className={`btn btn-sm btn-auto ${replied ? 'btn-secondary' : 'btn-primary'}`} onClick={() => setReplied(r => !r)}>
          {replied ? 'Reset' : 'Dana replies on day 2'}</button>
      </div>
      <div className="sq-preview" aria-live="polite">
        <span className="sq-meta">{s.kind}, {s.when.toLowerCase()}{skipped(sel) ? '. Not sent, because Dana replied.' : ''}</span>
        {s.kind === 'Text'
          ? <div className={`sq-bubble${skipped(sel) ? ' muted' : ''}`}>{s.body}</div>
          : <div className={`sq-mail${skipped(sel) ? ' muted' : ''}`}>
              {s.ab && <div className="sq-versions" role="group" aria-label="A/B versions">
                {(['A', 'B'] as const).map(v => <button key={v} type="button" aria-pressed={version === v} onClick={() => setVersion(v)}>Version {v}{v === 'B' && <span className="badge badge-active">Leading</span>}</button>)}
              </div>}
              <strong>{s.ab && version === 'B' ? s.ab.b : s.title}</strong>
              <p>{s.body}</p>
              {s.ab && <span className="sq-lead">{s.ab.lead}. Keep the winner with one click.</span>}
            </div>}
      </div>
    </div>
  );
}

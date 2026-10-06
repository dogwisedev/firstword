'use client';
// The interactive demos. Nothing moves until the visitor clicks.
import { useEffect, useState } from 'react';
import { CURRENCIES, PLANS, type Currency } from '@/lib/marketing/pricing';

// ── AI prompt -> HTML -> paste -> polished email ─────────────────────────────
const PROMPT = 'Write a spring offer email for my plumbing company: 15% off water heater tune-ups, friendly, with a big button to book.';
const HTML = `<table width="600" style="font-family:Georgia">
  <tr><td style="background:#1F4E5F;color:#fff;
      padding:40px;text-align:center">
    <h1>Spring tune-up season</h1>
    <p>15% off water heater service</p>
  </td></tr>
  <tr><td style="padding:32px">
    <p>Hi {{contact.firstname | there}},</p>
    <a href="{{sender.booking_link}}"
       style="background:#E8A33D">Book my tune-up</a>
  …`;
const STEPS = ['Ask your AI', 'Paste the HTML', 'Send it, personalised'] as const;

export function EmailDemo() {
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState(PROMPT.length);
  useEffect(() => {
    if (step !== 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setTyped(PROMPT.length); return; }
    setTyped(0);
    const t = setInterval(() => setTyped(n => (n >= PROMPT.length ? (clearInterval(t), n) : n + 2)), 18);
    return () => clearInterval(t);
  }, [step]);
  return (
    <div className="ed">
      <div className="ed-tabs" role="tablist" aria-label="From AI draft to sent email">
        {STEPS.map((s, i) => (
          <button key={s} type="button" role="tab" aria-selected={step === i} className={step === i ? 'on' : ''} onClick={() => setStep(i)}>
            <span className="ed-n">{i + 1}</span>{s}
          </button>
        ))}
      </div>
      <div className="ed-stage" role="tabpanel">
        {step === 0 && (
          <div className="ed-chat">
            <div className="ed-ask"><span className="ed-who">You, in ChatGPT or Claude</span><p>{PROMPT.slice(0, typed)}<span className="ed-caret" /></p></div>
            {typed >= PROMPT.length && <div className="ed-answer"><span className="ed-who">AI</span><pre>{HTML}</pre></div>}
            <button type="button" className="btn btn-primary btn-auto" onClick={() => setStep(1)}>Copy the HTML</button>
          </div>
        )}
        {step === 1 && (
          <div className="ed-paste">
            <div className="ed-dialog">
              <strong>Import HTML</strong>
              <pre className="ed-code">{HTML}</pre>
              <ul className="ed-checks">
                <li>Scripts and tracking pixels removed</li>
                <li>Fields kept: <code>{'{{contact.firstname}}'}</code>, <code>{'{{sender.booking_link}}'}</code></li>
                <li>Spam check: 96 out of 100</li>
              </ul>
              <button type="button" className="btn btn-primary btn-auto" onClick={() => setStep(2)}>Import</button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="ed-inbox">
            <div className="ed-mail">
              <div className="ed-mail-head"><strong>Harbor Plumbing</strong><span>Spring tune-up season: 15% off</span></div>
              <div className="ed-hero"><h4>Spring tune-up season</h4><p>15% off water heater service</p></div>
              <div className="ed-body">
                <p>Hi <mark>Dana</mark>,</p>
                <p>Hard water and a long winter take it out of a water heater. Book a tune-up before April 30 and we’ll take 15% off.</p>
                <span className="ed-button">Book my tune-up</span>
                <p className="ed-foot">Harbor Plumbing, 12 Harbor St, Austin TX. <u>Unsubscribe</u></p>
              </div>
            </div>
            <p className="ed-note">Sent from Sam’s own Gmail. Dana’s name filled in, the footer and unsubscribe link added for you, and every click tracked.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Messy spreadsheet in, clean contacts out ─────────────────────────────────
const MESSY = [
  ['JOHN SMITH', ' John.Smith@GMAIL.com ', '(512) 555-0101 x23', '13/03/26'],
  ["mary o'neil", 'mary@gmial.com', '512.555.0102', '04/03/26'],
  ['Smith, Jane', 'N/A', '+1 512 555 0103', '#VALUE!'],
];
const CLEAN = [
  ['John Smith', 'john.smith@gmail.com', '+1 512 555 0101', 'Mar 13, 2026'],
  ["Mary O'Neil", 'mary@gmail.com', '+1 512 555 0102', 'Mar 4, 2026'],
  ['Jane Smith', '', '+1 512 555 0103', ''],
];
export function SheetDemo() {
  const [clean, setClean] = useState(false);
  const rows = clean ? CLEAN : MESSY;
  return (
    <div className="sd">
      <div className="sd-switch" role="group" aria-label="Show the spreadsheet">
        <button type="button" aria-pressed={!clean} onClick={() => setClean(false)}>Your spreadsheet</button>
        <button type="button" aria-pressed={clean} onClick={() => setClean(true)}>After Firstword</button>
      </div>
      <div className="sd-wrap"><table className={`sd-table${clean ? ' is-clean' : ''}`}>
        <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Visit date</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={clean && MESSY[i]![j] !== c ? 'fixed' : ''}>{c || <span className="sd-empty">empty</span>}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="sd-note">{clean ? 'Names fixed, the phone extension kept, dates read correctly, a likely typo fixed once you agreed, and junk like N/A cleared. You see every change before anything is saved.' : 'Title rows, odd column names, ALL CAPS, typos, extensions, day-first dates and #VALUE! cells. Drop it in as it is.'}</p>
    </div>
  );
}

// ── Pricing ──────────────────────────────────────────────────────────────────
export function Pricing({ initial, signupUrl }: { initial: Currency; signupUrl: string }) {
  const [cur, setCur] = useState<Currency>(initial);
  const [yearly, setYearly] = useState(false);
  useEffect(() => { try { const v = localStorage.getItem('fw-currency'); if (v && v in CURRENCIES) setCur(v as Currency); } catch { /* ignore */ } }, []);
  const pick = (c: Currency) => { setCur(c); try { localStorage.setItem('fw-currency', c); } catch { /* ignore */ } };
  const sym = CURRENCIES[cur].symbol;
  return (
    <div className="pr">
      <div className="pr-controls">
        <div className="pr-seg" role="group" aria-label="Billing">
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly, 2 months free</button>
        </div>
        <label className="pr-cur"><span className="sr-only">Currency</span>
          <select value={cur} onChange={e => pick(e.target.value as Currency)}>
            {(Object.keys(CURRENCIES) as Currency[]).map(c => <option key={c} value={c}>{CURRENCIES[c].symbol} {c}</option>)}
          </select></label>
      </div>
      <div className="pr-plans">
        {PLANS.map(p => (
          <article key={p.id} className={`pr-plan${p.featured ? ' is-featured' : ''}`}>
            <h3>{p.name}</h3>
            <p className="pr-who">{p.who}</p>
            <p className="pr-price"><span className="pr-amount">{sym}{(yearly ? p.yearly : p.monthly)[cur]}</span><span className="pr-per">per month{yearly ? ', billed yearly' : ''}</span></p>
            <p className="pr-senders"><strong>{p.senders}</strong>{p.extraSender && <>, then {sym}{p.extraSender[cur]} per extra sender</>}</p>
            <a className={`btn ${p.featured ? 'btn-primary' : 'btn-secondary'}`} href={`${signupUrl}?plan=${p.id}`}>Start 14-day trial</a>
            <ul>{p.features.map(f => <li key={f}>{f}</li>)}</ul>
          </article>
        ))}
      </div>
      <p className="pr-fine">Every plan has every feature. A sender is one person sending from their own mailbox. The trial asks for a card and charges nothing for 14 days; cancel any time.{CURRENCIES[cur].vat ? ' Prices exclude VAT where it applies.' : ''} More than 15 senders? <a href="mailto:hello@firstword.io">Talk to us</a>.</p>
    </div>
  );
}

'use client';
// Import: add a file (or paste cells, or a Google Sheet link) -> match columns -> review -> done.
// Files are read and cleaned in the browser, then sent in batches; the server checks everything again.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import Papa from 'papaparse';
import readExcelFile from 'read-excel-file/browser';
import { cleanRows, dedupe, findHeaderRow, guessMapping, cellText, STARTER_CSV, TARGET_LABEL, MAX_BATCH, type CleanRow, type Mapping, type Target } from '@/lib/import/normalize';


type Result = { created: number; updated: number; unchanged: number; skipped: number; enrolled: number; notEnrolled: number; failed: { line: number; reason: string }[] };
const TARGETS: Target[] = ['email', 'phone', 'firstName', 'lastName', 'fullName', 'owner', 'custom', 'skip'];

function decode(buf: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8').decode(buf);
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(buf) : utf8;   // old Excel CSVs
}
const parseText = (text: string, tabs = false) => (Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { delimiter: tabs ? '\t' : '', skipEmptyLines: false }).data);

export function ImportWizard({ sequences }: { sequences: { id: string; name: string }[] }) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [name, setName] = useState('');
  const [grid, setGrid] = useState<unknown[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<Mapping[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paste, setPaste] = useState('');
  const [link, setLink] = useState('');
  const [useFixes, setUseFixes] = useState(true);
  const [existing, setExisting] = useState<'update' | 'skip'>('update');
  const [campaignId, setCampaignId] = useState('');
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  function load(rows: unknown[][], fileName: string) {
    const nonEmpty = rows.filter(r => (r ?? []).some(c => cellText(c)));
    if (nonEmpty.length < 2) { setError('That doesn’t have a header row and at least one person. Check you picked the right file or sheet.'); return; }
    const h = findHeaderRow(rows);
    setGrid(rows); setName(fileName); setHeaderRow(h);
    setMapping(guessMapping((rows[h] ?? []).map(cellText), rows.slice(h + 1, h + 21)));
    setError(null); setStep(2);
  }
  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true); setError(null);
    try {
      if (/\.xlsx$/i.test(f.name)) { const sheets = await readExcelFile(f); load(sheets[0]?.data ?? [], f.name); }
      else if (/\.(csv|tsv|txt)$/i.test(f.name)) load(parseText(decode(await f.arrayBuffer())), f.name);
      else setError('Use an Excel file (.xlsx) or a CSV. For an older .xls file, open it in Excel and save it as .xlsx first.');
    } catch { setError('Firstword couldn’t read that file. Try saving it again as .xlsx or CSV.'); }
    setBusy(false);
  }
  async function onLink() {
    setBusy(true); setError(null);
    const r = await fetch('/api/contacts/import/sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setError(d.problems?.[0] ?? 'Couldn’t open that sheet.'); return; }
    load(parseText(d.text), 'Google Sheet');
  }

  const headers = useMemo(() => (grid[headerRow] ?? []).map(cellText), [grid, headerRow]);
  const cleaned = useMemo(() => (step >= 3 ? dedupe(cleanRows(grid, headerRow, mapping)) : { rows: [] as CleanRow[], merged: 0 }), [step, grid, headerRow, mapping]);
  const ready = cleaned.rows.filter(r => r.email || r.phone);
  const blocked = cleaned.rows.filter(r => !r.email && !r.phone);
  const warned = ready.filter(r => r.problems.length);
  const changed = ready.filter(r => r.changes.length);
  const typos = ready.filter(r => r.suggestion);
  const hasContactColumn = mapping.some(m => m.target === 'email' || m.target === 'phone');

  async function runImport() {
    setBusy(true); setProgress(0);
    const columns = mapping.filter(m => m.target === 'custom' && m.key).map(m => ({ key: m.key!, label: m.header }));
    const rows = ready.map(r => ({ line: r.line, email: useFixes && r.suggestion ? r.suggestion : r.email, phone: r.phone, firstName: r.firstName, lastName: r.lastName, owner: r.owner, fields: r.fields }));
    const total: Result = { created: 0, updated: 0, unchanged: 0, skipped: 0, enrolled: 0, notEnrolled: 0, failed: blocked.map(r => ({ line: r.line, reason: r.problems[0]! })) };
    for (let i = 0; i < rows.length; i += MAX_BATCH) {
      const res = await fetch('/api/contacts/import', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: rows.slice(i, i + MAX_BATCH), columns, existing, campaignId: campaignId || null, consent: true, fileName: name }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { setError(d.problems?.[0] ?? 'The import stopped part way. Contacts already saved are kept; try the rest again.'); setBusy(false); return; }
      for (const k of ['created', 'updated', 'unchanged', 'skipped', 'enrolled', 'notEnrolled'] as const) total[k] += d[k];
      total.failed.push(...d.failed);
      setProgress(Math.min(rows.length, i + MAX_BATCH) / rows.length);
    }
    setResult(total); setBusy(false); setStep(4);
  }
  function download(rows: { line: number; reason: string }[]) {
    const byLine = new Map(grid.map((r, i) => [i + 1, r]));
    const csv = Papa.unparse([['Row', 'Problem', ...headers], ...rows.map(f => [f.line, f.reason, ...((byLine.get(f.line) ?? []) as unknown[]).map(cellText)])]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'rows-to-fix.csv'; a.click();
  }
  const starter = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([STARTER_CSV], { type: 'text/csv' })); a.download = 'firstword-contacts.csv'; a.click(); };

  return (
    <main className="page page-wide import">
      <header className="page-head"><div><p><Link href="/app/contacts">← Contacts</Link></p><h1>Import contacts</h1></div></header>
      <ol className="import-steps">{['Add your file', 'Match columns', 'Review', 'Done'].map((s, i) => <li key={s} className={step === i + 1 ? 'on' : step > i + 1 ? 'done' : ''}>{s}</li>)}</ol>
      {error && <p className="notice notice-error" role="alert">{error}</p>}

      {step === 1 && <>
        <label className={`drop${busy ? ' busy' : ''}`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
          <input type="file" accept=".xlsx,.csv,.tsv,.txt" hidden onChange={e => onFile(e.target.files?.[0])} />
          <strong>{busy ? 'Reading…' : 'Drop an Excel or CSV file here'}</strong><span className="hint">or click to choose one</span>
        </label>
        <p className="hint">Starting from scratch? <button type="button" className="btn btn-quiet link-btn" onClick={starter}>Download the starter spreadsheet</button>. It has the right columns already, so everything matches automatically.</p>
        <div className="import-alt">
          <section className="card"><h2>Paste from Excel</h2><p className="hint">Select the cells in Excel or Google Sheets, including the header row, copy, and paste here.</p>
            <textarea className="input textarea" rows={5} value={paste} onChange={e => setPaste(e.target.value)} placeholder={'First name\tEmail\tPhone\nJordan\tjordan@example.com\t(512) 555-0101'} aria-label="Pasted cells" />
            <div><button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!paste.trim()} onClick={() => load(parseText(paste, paste.includes('\t')), 'Pasted cells')}>Use these cells</button></div></section>
          <section className="card"><h2>Google Sheet link</h2><p className="hint">Paste the sheet’s address. It must be shared as “Anyone with the link can view”.</p>
            <input className="input" value={link} onChange={e => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="Google Sheet link" />
            <p className="hint">Anyone who has that link can see the sheet, including names, emails and phone numbers. If that worries you, download it as .xlsx and upload the file instead.</p>
            <div><button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!link.trim() || busy} onClick={onLink}>{busy ? 'Opening…' : 'Open sheet'}</button></div></section>
        </div>
      </>}

      {step === 2 && <>
        <p>We matched the columns in <strong>{name}</strong>. Check each one, then continue.</p>
        <div className="row-inline"><label>Headers are on row <select className="input input-sm" value={headerRow} onChange={e => { const h = Number(e.target.value); setHeaderRow(h); setMapping(guessMapping((grid[h] ?? []).map(cellText), grid.slice(h + 1, h + 21))); }}>
          {grid.slice(0, 10).map((_r, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label></div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Your column</th><th>Examples</th><th>Import as</th></tr></thead>
          <tbody>{mapping.map((m, i) => (
            <tr key={i}>
              <td><strong>{m.header}</strong></td>
              <td className="detail">{grid.slice(headerRow + 1).map(r => cellText(r?.[m.index])).filter(Boolean).slice(0, 3).join(' · ') || <span className="hint">empty</span>}</td>
              <td><select className="input input-sm" value={m.target} onChange={e => setMapping(mapping.map((x, j) => j === i ? { ...x, target: e.target.value as Target } : (e.target.value !== 'custom' && e.target.value !== 'skip' && x.target === e.target.value ? { ...x, target: 'skip' } : x)))}>
                {TARGETS.map(t => <option key={t} value={t}>{t === 'custom' ? `Keep as a field: {{contact.${m.key ?? 'field'}}}` : TARGET_LABEL[t]}</option>)}</select></td>
            </tr>))}</tbody>
        </table></div>
        {!hasContactColumn && <p className="notice notice-error">Choose which column is the Email or the Phone. Firstword needs at least one to contact people.</p>}
        <div className="row-inline"><button type="button" className="btn btn-secondary btn-auto" onClick={() => setStep(1)}>Back</button>
          <button type="button" className="btn btn-primary btn-auto" disabled={!hasContactColumn} onClick={() => setStep(3)}>Continue</button></div>
      </>}

      {step === 3 && <>
        <section className="stats">
          <div className="stat"><span className="stat-label">Ready to import</span><strong className="stat-value">{ready.length.toLocaleString()}</strong></div>
          <div className="stat"><span className="stat-label">Tidied up</span><strong className="stat-value">{changed.length.toLocaleString()}</strong></div>
          <div className="stat"><span className="stat-label">Duplicates merged</span><strong className="stat-value">{cleaned.merged.toLocaleString()}</strong></div>
          <div className="stat"><span className="stat-label">Can’t be imported</span><strong className="stat-value">{blocked.length.toLocaleString()}</strong></div>
        </section>
        {typos.length > 0 && <section className="card"><h2>Possible typos in {typos.length} {typos.length === 1 ? 'email' : 'emails'}</h2>
          <ul className="fix-list">{typos.slice(0, 8).map(r => <li key={r.line}>Row {r.line}: {r.email} → <strong>{r.suggestion}</strong></li>)}</ul>
          <label className="check"><input type="checkbox" checked={useFixes} onChange={e => setUseFixes(e.target.checked)} /> Use the suggested fixes</label></section>}
        {blocked.length > 0 && <section className="card"><h2>{blocked.length} {blocked.length === 1 ? 'row' : 'rows'} without a working email or phone</h2>
          <ul className="fix-list">{blocked.slice(0, 8).map(r => <li key={r.line}>Row {r.line}: {r.problems.slice(1).join('; ') || r.problems[0]}</li>)}</ul>
          <div><button type="button" className="btn btn-secondary btn-sm btn-auto" onClick={() => download(blocked.map(r => ({ line: r.line, reason: r.problems.join('; ') })))}>Download these rows to fix in Excel</button></div></section>}
        {(changed.length > 0 || warned.length > 0) && <details className="card help"><summary>See what was tidied ({changed.length + warned.length})</summary>
          <ul className="fix-list">{[...changed, ...warned].slice(0, 40).map(r => <li key={r.line}>Row {r.line}: {[...r.changes, ...r.problems].join('; ')}</li>)}</ul></details>}
        <section className="card">
          <h2>Before importing</h2>
          <div className="radio-row"><span>People already in your contacts:</span>
            <label><input type="radio" checked={existing === 'update'} onChange={() => setExisting('update')} /> Update them with this file</label>
            <label><input type="radio" checked={existing === 'skip'} onChange={() => setExisting('skip')} /> Leave them as they are</label></div>
          <label className="field"><span><strong>Start these contacts on a sequence</strong> (optional)</span>
            <select className="input" value={campaignId} onChange={e => setCampaignId(e.target.value)}>
              <option value="">Don’t start a sequence</option>{sequences.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
            {!sequences.length && <span className="hint">Only sequences that are on are listed.</span>}</label>
          <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> These people agreed to hear from us by email or text.</label>
          <div className="row-inline"><button type="button" className="btn btn-secondary btn-auto" onClick={() => setStep(2)} disabled={busy}>Back</button>
            <button type="button" className="btn btn-primary btn-auto" disabled={!consent || !ready.length || busy} onClick={runImport}>
              {busy ? `Importing… ${Math.round(progress * 100)}%` : `Import ${ready.length.toLocaleString()} ${ready.length === 1 ? 'contact' : 'contacts'}`}</button></div>
        </section>
      </>}

      {step === 4 && result && <section className="card">
        <h2>Import finished</h2>
        <ul className="fix-list">
          <li><strong>{result.created}</strong> added, <strong>{result.updated}</strong> updated{result.unchanged ? `, ${result.unchanged} already up to date` : ''}{result.skipped ? `, ${result.skipped} left as they were` : ''}.</li>
          {campaignId && <li><strong>{result.enrolled}</strong> started on {sequences.find(s => s.id === campaignId)?.name}{result.notEnrolled ? `; ${result.notEnrolled} weren’t, because they’re already in a sequence or have been through this one` : ''}.</li>}
          {result.failed.length > 0 && <li>{result.failed.length} couldn’t be imported.</li>}
        </ul>
        <div className="row-inline">
          <Link className="btn btn-primary btn-auto" href="/app/contacts">See contacts</Link>
          {result.failed.length > 0 && <button type="button" className="btn btn-secondary btn-auto" onClick={() => download(result.failed)}>Download rows to fix</button>}
          <button type="button" className="btn btn-quiet" onClick={() => { setStep(1); setResult(null); setConsent(false); setGrid([]); }}>Import another</button>
        </div>
      </section>}
    </main>
  );
}

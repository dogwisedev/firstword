'use client';
// The marketing email builder: GrapesJS with the newsletter preset, bundled with the app.
import 'grapesjs/dist/css/grapes.min.css';
// The builder's panel icons, bundled so it never depends on a public CDN.
import 'font-awesome/css/font-awesome.min.css';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Editor } from 'grapesjs';
import { forBuilder } from '@/lib/designs/html';
import { SENDER_FIELDS } from '@/lib/sequences/rules';
import { PreviewModal, Modal } from './modals';

type Design = { id: string; name: string; html: string; project: Record<string, unknown> | null; version: number };
type Prop = { name: string; label: string };

/** A complete HTML document with CSS inlined, which is what email clients need. */
export function exportHtml(editor: Editor): string {
  let body: string;
  try { body = editor.runCommand('gjs-get-inlined-html') as string; } catch { body = ''; }
  if (!body) body = `${editor.getHtml()}<style>${editor.getCss()}</style>`;
  body = body.replace(/^<body[^>]*>|<\/body>$/g, '');
  return `<!doctype html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>\n<body style="margin:0;padding:0">${body}</body></html>`;
}

export function Builder({ initial, hubspotConnected, fieldDefs = [] }: { initial: Design; hubspotConnected: boolean; fieldDefs?: { scope: string; key: string; label: string }[] }) {
  const holder = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const [name, setName] = useState(initial.name);
  const [version, setVersion] = useState(initial.version);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [note, setNote] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);
  const [modal, setModal] = useState<null | 'import' | 'export' | 'preview'>(null);
  const [html, setHtml] = useState('');
  const [props, setProps] = useState<{ contact: Prop[]; deal: Prop[] }>({ contact: [], deal: [] });

  useEffect(() => {
    let editor: Editor | null = null;
    let cancelled = false;
    (async () => {
      const grapesjs = (await import('grapesjs')).default;
      const newsletter = (await import('grapesjs-preset-newsletter')).default;
      if (cancelled || !holder.current) return;
      editor = grapesjs.init({
        container: holder.current, height: '100%', width: 'auto', storageManager: false, fromElement: false, cssIcons: '',
        plugins: [newsletter], pluginsOpts: { [newsletter as unknown as string]: { modalTitleImport: 'Import HTML' } },
        canvas: { scripts: [], styles: [] },
      });
      // Reopen the saved builder project; fall back to the HTML if it's missing or unusable.
      const pages = (initial.project as { pages?: { frames?: unknown[] }[] } | null)?.pages;
      let loaded = false;
      if (Array.isArray(pages) && pages.some(pg => Array.isArray(pg.frames) && pg.frames.length)) {
        try { editor.loadProjectData(initial.project!); loaded = true; } catch { loaded = false; }
      }
      if (!loaded) editor.setComponents(forBuilder(initial.html));
      editorRef.current = editor;
      // Changes made while loading don't count as edits.
      setTimeout(() => { if (!cancelled) { editor?.on('update', () => setDirty(true)); setReady(true); } }, 300);
    })();
    return () => { cancelled = true; editor?.destroy(); editorRef.current = null; };
  }, [initial]);

  useEffect(() => {
    if (!hubspotConnected) return;
    Promise.all(['contact', 'deal'].map(o => fetch(`/api/contact-properties?object=${o}`).then(r => (r.ok ? r.json() : { properties: [] }))))
      .then(([c, d]) => setProps({ contact: c.properties, deal: d.properties })).catch(() => {});
  }, [hubspotConnected]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function save() {
    const editor = editorRef.current; if (!editor) return;
    setBusy(true); setNote(null);
    const res = await fetch(`/api/designs/${initial.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, name: name.trim() || 'Untitled design', html: exportHtml(editor), project: editor.getProjectData() }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.status === 409) { setNote({ kind: 'error', text: 'Someone else saved this design after you opened it. Reload to see their version; your changes here would be lost.' }); return; }
    if (!res.ok) { setNote({ kind: 'error', text: data.problems?.[0] ?? 'Couldn’t save. Try again.' }); return; }
    setVersion(data.version); setDirty(false); setNote({ kind: 'info', text: 'Saved.' });
  }

  /** Puts a field at the cursor if text is being edited; otherwise copies it to paste. */
  async function insertField(token: string) {
    const editor = editorRef.current as (Editor & { getEditing?: () => unknown }) | null;
    const rte = (editor?.RichTextEditor as unknown as { globalRte?: { insertHTML?: (v: string) => void } } | undefined)?.globalRte;
    if (editor?.getEditing?.() && rte?.insertHTML) { rte.insertHTML(token); setDirty(true); return; }
    try { await navigator.clipboard.writeText(token); setNote({ kind: 'info', text: `Copied ${token}. Double-click into any text and paste it.` }); }
    catch { setNote({ kind: 'info', text: `Double-click into any text and type ${token}` }); }
  }

  function importHtml(raw: string) {
    const editor = editorRef.current; if (!editor) return;
    editor.DomComponents.clear(); editor.CssComposer.clear();
    editor.setComponents(forBuilder(raw));
    setDirty(true); setModal(null); setNote({ kind: 'info', text: 'Imported. Check it in Preview, then save.' });
  }

  const open = (m: 'export' | 'preview') => { if (editorRef.current) { setHtml(exportHtml(editorRef.current)); setModal(m); } };

  return (
    <div className="builder">
      <header className="builder-bar">
        <Link href="/app/designs" className="btn btn-quiet" onClick={e => { if (dirty && !confirm('Leave without saving?')) e.preventDefault(); }}>← Email designs</Link>
        <input className="title-input builder-name" aria-label="Design name" value={name} maxLength={120} onChange={e => { setName(e.target.value); setDirty(true); }} />
        {dirty && <span className="hint">Unsaved changes</span>}
        <span className="spacer" />
        <select className="input input-sm picker" value="" aria-label="Insert field" disabled={!ready} onChange={e => { if (e.target.value) insertField(`{{${e.target.value}}}`); }}>
          <option value="">Insert field…</option>
          <optgroup label="Sender">{SENDER_FIELDS.map(f => <option key={f} value={`sender.${f}`}>{f.replace('_', ' ')}</option>)}
            {fieldDefs.filter(d => d.scope === 'sender').map(d => <option key={d.key} value={`sender.${d.key}`}>{d.label}</option>)}</optgroup>
          {fieldDefs.some(d => d.scope === 'workspace') && <optgroup label="Workspace">{fieldDefs.filter(d => d.scope === 'workspace').map(d => <option key={d.key} value={`workspace.${d.key}`}>{d.label}</option>)}</optgroup>}
          {props.contact.length > 0 && <optgroup label="Contact">{props.contact.map(p => <option key={p.name} value={`contact.${p.name}`}>{p.label}</option>)}</optgroup>}
          {props.deal.length > 0 && <optgroup label="Deal">{props.deal.map(p => <option key={p.name} value={`deal.${p.name}`}>{p.label}</option>)}</optgroup>}
        </select>
        <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!ready} onClick={() => setModal('import')}>Import HTML</button>
        <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!ready} onClick={() => open('export')}>Export HTML</button>
        <button type="button" className="btn btn-secondary btn-sm btn-auto" disabled={!ready} onClick={() => open('preview')}>Preview</button>
        <button type="button" className="btn btn-primary btn-sm btn-auto" disabled={!ready || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
      </header>
      {note && <p className={`notice notice-${note.kind} builder-note`} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</p>}
      {!ready && <p className="builder-loading">Loading the builder…</p>}
      <div ref={holder} className="builder-canvas" />

      {modal === 'import' && <ImportModal onClose={() => setModal(null)} onImport={importHtml} />}
      {modal === 'export' && <ExportModal html={html} name={name} onClose={() => setModal(null)} />}
      {modal === 'preview' && <PreviewModal html={html} designId={initial.id} onClose={() => setModal(null)} />}
    </div>
  );
}

export function ImportModal({ onClose, onImport, title = 'Import HTML' }: { onClose: () => void; onImport: (html: string) => void; title?: string }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  async function file(f?: File) {
    if (!f) return;
    if (f.size > 500_000) { setError('That file is over 500 KB. Emails that large get cut off.'); return; }
    setText(await f.text()); setError(null);
  }
  return (
    <Modal title={title} onClose={onClose}>
      <p className="hint">Paste HTML, for example from an AI tool or another email platform, or upload a .html file. It replaces what’s in the builder now.</p>
      <label className="btn btn-secondary btn-sm btn-auto file-btn">Upload .html file<input type="file" accept=".html,.htm,text/html" onChange={e => file(e.target.files?.[0])} /></label>
      <textarea className="input textarea code" rows={14} value={text} onChange={e => setText(e.target.value)} placeholder="<html>…</html>" aria-label="HTML" />
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn btn-secondary btn-auto" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn-primary btn-auto" disabled={!text.trim()} onClick={() => onImport(text)}>Import</button>
      </div>
    </Modal>
  );
}

function ExportModal({ html, name, onClose }: { html: string; name: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const download = () => {
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${(name || 'design').replace(/[^\w-]+/g, '-').toLowerCase()}.html` });
    a.click(); URL.revokeObjectURL(url);
  };
  return (
    <Modal title="Export HTML" onClose={onClose}>
      <p className="hint">Email-ready HTML with styles inlined. Fields like {'{{contact.firstname}}'} are filled in when it sends.</p>
      <textarea className="input textarea code" rows={14} readOnly value={html} aria-label="Exported HTML" />
      <div className="modal-actions">
        <button type="button" className="btn btn-secondary btn-auto" onClick={async () => { await navigator.clipboard.writeText(html); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>
        <button type="button" className="btn btn-primary btn-auto" onClick={download}>Download .html</button>
      </div>
    </Modal>
  );
}

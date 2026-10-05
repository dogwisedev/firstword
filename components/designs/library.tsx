'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ImportModal } from './builder';
import { SafeFrame, scoreLabel } from './modals';
import { SectionTabs, SEQUENCE_TABS } from '../section-tabs';

type D = { id: string; name: string; score: number | null; source: 'builder' | 'html'; updatedAt: string; html: string; usedIn: number };

async function post(path: string, body?: unknown, method = 'POST') {
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { ok: res.ok, data: await res.json().catch(() => ({})) };
}

export function DesignLibrary({ designs }: { designs: D[] }) {
  const router = useRouter();
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(html?: string) {
    const { ok, data } = await post('/api/designs', { name: html ? 'Imported design' : 'Untitled design', ...(html ? { html } : {}) });
    if (ok) router.push(`/builder/${data.id}`); else setError(data.problems?.[0] ?? 'Couldn’t create the design.');
  }
  async function duplicate(id: string) { const { ok } = await post(`/api/designs/${id}/duplicate`); if (ok) router.refresh(); }
  async function remove(d: D) {
    if (!confirm(`Delete "${d.name}"?`)) return;
    const { ok, data } = await post(`/api/designs/${d.id}`, undefined, 'DELETE');
    if (ok) router.refresh(); else setError(data.problems?.[0] ?? 'Couldn’t delete it.');
  }

  return (
    <main className="page page-wide">
      <SectionTabs items={SEQUENCE_TABS} />
      <header className="page-head">
        <div><h1>Email designs</h1><p>Marketing emails you build once and use in any sequence step.</p></div>
        <div className="row-inline">
          <button type="button" className="btn btn-secondary btn-auto" onClick={() => setImporting(true)}>Import HTML</button>
          <button type="button" className="btn btn-primary btn-auto" onClick={() => create()}>New design</button>
        </div>
      </header>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {designs.length === 0 ? (
        <div className="empty">
          <h2>Build your first marketing email</h2>
          <p>Start from a simple layout and drag in text, images and buttons, or import HTML you already have.</p>
          <button type="button" className="btn btn-primary btn-auto" onClick={() => create()}>New design</button>
        </div>
      ) : (
        <ul className="design-grid">
          {designs.map(d => {
            const s = scoreLabel(d.score);
            return (
              <li key={d.id} className="design-card">
                <Link href={`/builder/${d.id}`} className="design-thumb" aria-label={`Open ${d.name}`}>
                  <SafeFrame html={d.html} title={`${d.name} preview`} className="thumb-frame" />
                </Link>
                <div className="design-meta">
                  <Link href={`/builder/${d.id}`} className="design-name">{d.name}</Link>
                  <div className="row-inline">
                    <span className={s.cls}>{s.text}</span>
                    <span className="hint">{d.usedIn ? `Used in ${d.usedIn} ${d.usedIn === 1 ? 'step' : 'steps'}` : 'Not used yet'}</span>
                  </div>
                  <div className="row-inline">
                    <Link className="btn btn-secondary btn-sm btn-auto" href={`/builder/${d.id}`}>Edit</Link>
                    <button type="button" className="btn btn-quiet" onClick={() => duplicate(d.id)}>Duplicate</button>
                    <button type="button" className="btn btn-quiet" onClick={() => remove(d)}>Delete</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {importing && <ImportModal title="Import HTML as a new design" onClose={() => setImporting(false)} onImport={html => { setImporting(false); create(html); }} />}
    </main>
  );
}

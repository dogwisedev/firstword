'use client';
// The design part of a marketing step: choose a design, preview it, open it in the builder.
import { useCallback, useEffect, useState } from 'react';
import { SafeFrame, scoreLabel } from '@/components/designs/modals';

type Summary = { id: string; name: string; score: number | null };

export function DesignPanel({ designId, onChange }: { designId: string | null; onChange: (id: string | null) => void }) {
  const [list, setList] = useState<Summary[] | null>(null);
  const [html, setHtml] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch('/api/designs'); if (r.ok) setList((await r.json()).designs);
  }, []);
  useEffect(() => { load(); }, [load]);
  // The builder opens in a new tab; pick up its changes when people come back.
  useEffect(() => { const f = () => { load(); setHtml(null); }; window.addEventListener('focus', f); return () => window.removeEventListener('focus', f); }, [load]);
  useEffect(() => {
    if (!designId) { setHtml(null); return; }
    fetch(`/api/designs/${designId}`).then(r => (r.ok ? r.json() : null)).then(d => setHtml(d?.html ?? null)).catch(() => {});
  }, [designId, list]);

  async function createNew() {
    const r = await fetch('/api/designs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Untitled design' }) });
    if (!r.ok) return;
    const { id } = await r.json();
    onChange(id); await load();
    window.open(`/builder/${id}`, '_blank');
  }

  const current = list?.find(d => d.id === designId);
  const s = scoreLabel(current?.score);
  return (
    <div className="design-panel">
      <div className="field">
        <label htmlFor="design-choice">Design</label>
        <div className="row-inline">
          <select id="design-choice" className="input input-sm" value={designId ?? ''} onChange={e => onChange(e.target.value || null)}>
            <option value="">{list ? 'Choose a design…' : 'Loading designs…'}</option>
            {list?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          {designId && <a className="btn btn-secondary btn-sm btn-auto" href={`/builder/${designId}`} target="_blank" rel="noopener">Edit design</a>}
          <button type="button" className="btn btn-quiet" onClick={createNew}>+ New design</button>
          {current && <span className={s.cls}>{s.text}</span>}
        </div>
      </div>
      {html && <div className="design-preview"><SafeFrame html={html} title="Design preview" className="thumb-frame thumb-step" /></div>}
      {!designId && list?.length === 0 && <p className="hint">No designs yet. Create one, then come back here.</p>}
    </div>
  );
}

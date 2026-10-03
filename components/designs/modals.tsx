'use client';
import { useEffect, useState, type ReactNode } from 'react';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button></header>
        {children}
      </div>
    </div>
  );
}

/** Renders customer HTML safely: sandboxed, no scripts, no access to our page. */
export function SafeFrame({ html, width, title, className }: { html: string; width?: number; title: string; className?: string }) {
  return <iframe className={className ?? 'safe-frame'} sandbox="" srcDoc={html} title={title} style={width ? { width } : undefined} />;
}

type Report = { score: number; findings: { level: 'high' | 'medium' | 'low'; message: string }[]; text: string };

export function scoreLabel(score: number | null | undefined) {
  if (score == null) return { text: 'Not checked', cls: 'badge' };
  if (score >= 80) return { text: `Spam check ${score}`, cls: 'badge badge-active' };
  if (score >= 60) return { text: `Spam check ${score}`, cls: 'badge badge-paused' };
  return { text: `Spam check ${score}`, cls: 'badge badge-bad' };
}

export function PreviewModal({ html, designId, onClose, subject }: { html: string; designId: string; onClose: () => void; subject?: string | null }) {
  const [view, setView] = useState<'desktop' | 'mobile' | 'text'>('desktop');
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => {
    fetch(`/api/designs/${designId}/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ html, subject: subject ?? null }) })
      .then(r => r.json()).then(setReport).catch(() => {});
  }, [html, designId, subject]);
  const s = scoreLabel(report?.score);
  return (
    <Modal title="Preview" onClose={onClose} wide>
      <div className="preview-bar">
        <div className="tabs" role="tablist">
          {(['desktop', 'mobile', 'text'] as const).map(v => (
            <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {v === 'desktop' ? 'Desktop' : v === 'mobile' ? 'Mobile' : 'Plain text'}
            </button>
          ))}
        </div>
        {report && <span className={s.cls}>{s.text}</span>}
      </div>
      <div className="preview-grid">
        <div className="preview-stage">
          {view === 'text'
            ? <pre className="plain-text">{report?.text ?? 'Working it out…'}</pre>
            : <SafeFrame html={html} width={view === 'mobile' ? 375 : 640} title="Email preview" />}
          <p className="hint">Every marketing email also gets an unsubscribe link and your business address at the bottom when it sends.</p>
        </div>
        <aside className="preview-findings">
          <h3>Spam check</h3>
          {!report && <p className="hint">Checking…</p>}
          {report && report.findings.length === 0 && <p>No problems found.</p>}
          {report && <ul>{report.findings.map((f, i) => <li key={i} className={`finding finding-${f.level}`}>{f.message}</li>)}</ul>}
        </aside>
      </div>
    </Modal>
  );
}

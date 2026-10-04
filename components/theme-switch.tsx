'use client';
// Light / Match device / Dark. Saved per browser; applied before paint by the script in
// app/layout.tsx so pages never flash the wrong theme.
import { useEffect, useState } from 'react';

type Choice = 'light' | 'system' | 'dark';
const KEY = 'fw-theme';

function apply(c: Choice) {
  const el = document.documentElement;
  if (c === 'system') delete el.dataset.theme; else el.dataset.theme = c;
  try { if (c === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch { /* private mode */ }
}

const ICONS: Record<Choice, React.ReactNode> = {
  light: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  system: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>,
  dark: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>,
};
const LABEL: Record<Choice, string> = { light: 'Light', system: 'Match device', dark: 'Dark' };

export function ThemeSwitch() {
  const [choice, setChoice] = useState<Choice>('system');
  useEffect(() => {
    try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') setChoice(v); } catch { /* ignore */ }
  }, []);
  return (
    <div className="theme-switch" role="group" aria-label="Theme">
      {(['light', 'system', 'dark'] as const).map(c => (
        <button key={c} type="button" aria-pressed={choice === c} title={LABEL[c]} aria-label={LABEL[c]}
          onClick={() => { setChoice(c); apply(c); }}>{ICONS[c]}</button>
      ))}
    </div>
  );
}

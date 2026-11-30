'use client';
// Phones and small tablets only (hidden from 960px up, where the sidebar shows): a slim top
// bar with a Menu button that slides the sidebar in, and a bottom tab bar for the main places.
// Also labels table cells with their column heading, so tables can stack as cards on phones.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Wordmark } from './wordmark';

const ICON = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  sequences: <><circle cx="5" cy="6" r="2" /><circle cx="5" cy="18" r="2" /><path d="M5 8v8M10 6h10M10 18h10M10 12h7" /></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  contacts: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
  team: <><circle cx="8" cy="9" r="3" /><circle cx="17" cy="10" r="2.5" /><path d="M2 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15 15c3.2-.4 6 1.4 6 4.5" /></>,
} as const;

function labelTables(root: ParentNode = document) {
  for (const table of root.querySelectorAll<HTMLTableElement>('table.table')) {
    const heads = [...table.querySelectorAll('thead th')].map(th => (th.textContent ?? '').trim());
    if (!heads.length) continue;
    for (const row of table.querySelectorAll('tbody tr')) {
      let col = 0;
      for (const cell of row.children) {
        if (cell instanceof HTMLTableCellElement && cell.colSpan === 1 && cell.dataset.label !== heads[col]) cell.dataset.label = heads[col] ?? '';
        col += cell instanceof HTMLTableCellElement ? cell.colSpan : 1;
      }
    }
  }
}

export function MobileNav({ showContacts }: { showContacts: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  // The drawer is the sidebar itself; a class on <html> slides it in.
  useEffect(() => { document.documentElement.classList.toggle('nav-open', open); return () => document.documentElement.classList.remove('nav-open'); }, [open]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    labelTables();
    const obs = new MutationObserver(() => labelTables());
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);

  const tabs = [
    { href: '/app', label: 'Home', icon: ICON.home, on: path === '/app' },
    { href: '/app/sequences', label: 'Sequences', icon: ICON.sequences, on: path.startsWith('/app/sequences') || path === '/app/designs' },
    { href: '/app/activity', label: 'Activity', icon: ICON.activity, on: path === '/app/activity' || path.startsWith('/app/reports') },
    ...(showContacts ? [{ href: '/app/contacts', label: 'Contacts', icon: ICON.contacts, on: path.startsWith('/app/contacts') }] : []),
    { href: '/app/team', label: 'Team', icon: ICON.team, on: path === '/app/team' || path === '/app/senders' || path.startsWith('/app/connections') },
  ];
  return (<>
    <header className="mbar">
      <Wordmark href="/app" />
      <button type="button" className="mbar-menu" aria-expanded={open} aria-controls="app-side" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        <span>Menu</span>
      </button>
    </header>
    <div className="nav-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
    <button type="button" className="nav-close" aria-label="Close menu" onClick={() => setOpen(false)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
    <nav className="tabbar" aria-label="Main">
      {tabs.map(t => (
        <Link key={t.href} href={t.href} aria-current={t.on ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t.icon}</svg>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  </>);
}

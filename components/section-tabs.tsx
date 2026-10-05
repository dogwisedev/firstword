'use client';
// Tabs at the top of a section (Sequences | Email designs, Activity | Reports), and the
// Settings cog in the sidebar footer.
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function SectionTabs({ items }: { items: { href: string; label: string; match?: string }[] }) {
  const path = usePathname();
  return (
    <nav className="section-tabs" aria-label="Section">
      {items.map(i => {
        const on = path === i.href || (i.match ? path.startsWith(i.match) : false);
        return <Link key={i.href} href={i.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{i.label}</Link>;
      })}
    </nav>
  );
}

export const SEQUENCE_TABS = [{ href: '/app/sequences', label: 'Sequences' }, { href: '/app/designs', label: 'Email designs' }];
export const ACTIVITY_TABS = [{ href: '/app/activity', label: 'Activity' }, { href: '/app/reports', label: 'Reports', match: '/app/reports' }];

export function SettingsLink() {
  const on = usePathname() === '/app/settings';
  return (
    <Link href="/app/settings" className={`cog${on ? ' on' : ''}`} aria-label="Settings" title="Settings" aria-current={on ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </Link>
  );
}

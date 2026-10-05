import type { ReactNode } from 'react';
import Link from 'next/link';
import { backstage } from '@/lib/backstage/guard';
import { FreshLogin } from '@/components/backstage';

export const metadata = { title: 'Backstage', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function BackstageLayout({ children, params }: { children: ReactNode; params: Promise<{ key: string }> }) {
  const { key } = await params;
  const who = await backstage(key);
  const base = `/backstage/${key}`;
  if (who === 'stale') return (
    <main className="page"><header><h1>Log in again</h1><p>For safety, Backstage needs a login from the last 12 hours. You’ll come straight back here.</p></header>
      <p><FreshLogin next={base} /></p></main>
  );
  return (
    <div className="bs">
      <header className="bs-bar">
        <Link href={base} className="bs-title">Backstage</Link>
        <nav className="bs-nav"><Link href={base}>Overview</Link><Link href={`${base}/accounts`}>Accounts</Link></nav>
        <form action={`${base}/accounts`} className="bs-search"><input className="input input-sm" name="q" placeholder="Business, email, HubSpot portal ID…" aria-label="Search accounts" /></form>
        <span className="hint">{who.email}</span>
        <Link href="/app" className="btn btn-quiet">Exit</Link>
      </header>
      {children}
    </div>
  );
}

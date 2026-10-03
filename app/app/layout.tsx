import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { LogOutButton } from '@/components/workspace-forms';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, ctx } = await requireWorkspace();
  return (
    <>
      <header className="topbar">
        <Link href="/app" className="wordmark">Firstword</Link>
        <Link href="/onboarding" className="workspace" title="Switch workspace">{ctx.tenant.name}</Link>
        <span className="spacer" />
        <span className="who">{user.email}</span>
        <LogOutButton />
      </header>
      {children}
    </>
  );
}

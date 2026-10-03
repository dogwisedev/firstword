import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { listSequences } from '@/lib/sequences/store';
import { LogOutButton } from '@/components/workspace-forms';
import { SideNav } from '@/components/side-nav';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, ctx } = await requireWorkspace();
  const { folders, sequences } = await listSequences(ctx.tenantId);
  return (
    <div className="shell">
      <aside className="side">
        <div className="side-head">
          <Link href="/app" className="wordmark">Firstword</Link>
          <Link href="/onboarding" className="side-workspace" title="Switch workspace">{ctx.tenant.name}</Link>
        </div>
        <SideNav
          folders={folders.map(f => ({ id: f.id, name: f.name }))}
          sequences={sequences.map(s => ({ id: s.id, name: s.name, status: s.status, folderId: s.folderId }))}
        />
        <div className="side-foot">
          <span className="who" title={user.email}>{user.email}</span>
          <LogOutButton />
        </div>
      </aside>
      <div className="shell-main">{children}</div>
    </div>
  );
}

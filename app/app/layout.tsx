import type { ReactNode } from 'react';
import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { listSequences } from '@/lib/sequences/store';
import { LogOutButton } from '@/components/workspace-forms';
import { SideNav } from '@/components/side-nav';
import { Wordmark } from '@/components/wordmark';
import { ThemeSwitch } from '@/components/theme-switch';
import { ImpersonationBanner } from '@/components/backstage';
import { backstageHrefFor } from '@/lib/backstage/guard';
import { sourceOf } from '@/lib/contacts/source';
import { SettingsLink } from '@/components/section-tabs';
import { MobileNav } from '@/components/mobile-nav';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user, session, ctx } = await requireWorkspace();
  const backstage = (session as { impersonatedBy?: string | null }).impersonatedBy ? null : backstageHrefFor(user);
  const { folders, sequences } = await listSequences(ctx.tenantId);
  return (
    <div className="shell">
      <MobileNav showContacts={sourceOf(ctx) === 'firstword'} />
      <aside className="side" id="app-side">
        <div className="side-head">
          <Wordmark href="/app" />
          <Link href="/onboarding" className="side-workspace" title="Switch workspace">{ctx.tenant.name}</Link>
        </div>
        <SideNav
          folders={folders.map(f => ({ id: f.id, name: f.name }))}
          sequences={sequences.map(s => ({ id: s.id, name: s.name, status: s.status, folderId: s.folderId }))}
          showContacts={sourceOf(ctx) === 'firstword'}
        />
        <div className="side-foot">
          <div className="side-foot-row">
            <ThemeSwitch />
            <span className="row-inline" style={{ gap: '0.375rem' }}>
              {backstage && <Link href={backstage} prefetch={false} className="cog" aria-label="Backstage" title="Backstage (only you can see this)">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
              </Link>}
              <SettingsLink />
            </span>
          </div>
          <div className="side-foot-row">
            <span className="who" title={user.email}>{user.email}</span>
            <LogOutButton />
          </div>
        </div>
      </aside>
      <div className="shell-main">
        {(session as { impersonatedBy?: string | null }).impersonatedBy && <ImpersonationBanner email={user.email} />}
        {children}
      </div>
    </div>
  );
}

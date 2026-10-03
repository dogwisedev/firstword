// lib/auth/session.ts — who is signed in, and which workspace (tenant) they're working in.
//
// Pages call requireWorkspace(); API routes wrap their handler in withWorkspace().
// Both check the session, check the user is a member of the active workspace, and load
// the tenant context. Nothing customer-facing should run without going through one of them.
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { and, eq } from 'drizzle-orm';
import { auth, type Session } from './auth';
import { db } from '../core/db';
import { member, organization } from '../../db/auth-schema';
import { loadTenantContext, TenantUnavailableError, type TenantContext } from '../core/context';
import { createTenantForWorkspace } from './workspaces';

export type Role = 'owner' | 'admin' | 'member';
export type Workspace = { user: Session['user']; session: Session['session']; role: Role; ctx: TenantContext };

/** The current session, read once per request. */
export const getSession = cache(async (): Promise<Session | null> =>
  auth.api.getSession({ headers: await headers() }));

type Resolved = { ok: true; workspace: Workspace } | { ok: false; reason: 'signed_out' | 'no_workspace' | 'unavailable' };

const resolveWorkspace = cache(async (): Promise<Resolved> => {
  const s = await getSession();
  if (!s) return { ok: false, reason: 'signed_out' };
  const orgId = s.session.activeOrganizationId;
  if (!orgId) return { ok: false, reason: 'no_workspace' };

  const m = await db().select({ role: member.role }).from(member)
    .where(and(eq(member.organizationId, orgId), eq(member.userId, s.user.id))).limit(1);
  if (!m[0]) return { ok: false, reason: 'no_workspace' };

  let ctx: TenantContext;
  try {
    ctx = await loadTenantContext(orgId);
  } catch (err) {
    if (!(err instanceof TenantUnavailableError)) throw err;
    if (err.reason !== 'not found') return { ok: false, reason: 'unavailable' };
    // The workspace exists but its tenant doesn't (a failed hook). Create it and carry on.
    const org = (await db().select().from(organization).where(eq(organization.id, orgId)).limit(1))[0];
    if (!org) return { ok: false, reason: 'no_workspace' };
    await createTenantForWorkspace(org);
    ctx = await loadTenantContext(orgId);
  }
  return { ok: true, workspace: { user: s.user, session: s.session, role: m[0].role as Role, ctx } };
});

/** For pages. Sends people to log in or pick a workspace when needed. */
export async function requireWorkspace(): Promise<Workspace> {
  const r = await resolveWorkspace();
  if (r.ok) return r.workspace;
  if (r.reason === 'signed_out') redirect('/login');
  if (r.reason === 'unavailable') redirect('/workspace-unavailable');
  redirect('/onboarding');
}

/** For API routes: 401 when signed out, 403 without a usable workspace. */
export function withWorkspace<A extends unknown[]>(
  handler: (ws: Workspace, req: Request, ...rest: A) => Promise<Response>,
) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    const r = await resolveWorkspace();
    if (r.ok) return handler(r.workspace, req, ...rest);
    const status = r.reason === 'signed_out' ? 401 : 403;
    return Response.json({ error: r.reason }, { status });
  };
}

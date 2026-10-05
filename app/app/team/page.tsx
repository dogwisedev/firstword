import { requireWorkspace } from '@/lib/auth/session';
import { listTeam } from '@/lib/team/store';
import { TeamView } from '@/components/team';

export const metadata = { title: 'Team' };

export default async function TeamPage() {
  const { user, role, ctx } = await requireWorkspace();
  const { members, invites } = await listTeam(ctx.tenantId);
  return <TeamView me={user.id} myRole={role} appUrl={(process.env.APP_URL ?? '').replace(/\/+$/, '')}
    members={members.map(m => ({ ...m, joinedAt: m.joinedAt.toISOString() }))}
    invites={role === 'member' ? [] : invites.map(i => ({ ...i, expiresAt: i.expiresAt.toISOString(), createdAt: i.createdAt.toISOString() }))} />;
}

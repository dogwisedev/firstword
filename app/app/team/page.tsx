// Team: everyone in one list. A row can be a Firstword member, a HubSpot user, or both
// (matched by email), with their role, Gmail and booking link together.
import { requireWorkspace } from '@/lib/auth/session';
import { listTeam } from '@/lib/team/store';
import { listSenders } from '@/lib/sequences/store';
import { listGmailConnections } from '@/lib/integrations/google/connection';
import { googleConfigured } from '@/lib/integrations/google/config';
import { listFieldDefs } from '@/lib/fields/store';
import { PeopleView, type Person } from '@/components/team';
import { ensureMemberSender, sourceOf } from '@/lib/contacts/source';

export const metadata = { title: 'Team' };

const GMAIL_ERRORS: Record<string, string> = {
  denied: 'Gmail connection was cancelled.',
  expired: 'That connection attempt expired. Click Connect Gmail to try again.',
  missing_scope: 'Google didn’t give permission to send email. Connect again and tick the box that lets Firstword send email for you.',
  unverified_email: 'Google says that email address isn’t verified. Verify it with Google, then connect again.',
  not_configured: 'Gmail isn’t set up on this server yet.',
  failed: 'Gmail couldn’t be connected. Try again.',
};
const ORDER: Record<string, number> = { owner: 0, admin: 1, member: 2 };

export default async function TeamPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, role, ctx } = await requireWorkspace();
  const sp = await searchParams;
  const firstword = sourceOf(ctx) === 'firstword';
  if (firstword) for (const m of (await listTeam(ctx.tenantId)).members) await ensureMemberSender(ctx.tenantId, { id: m.userId, email: m.email, name: m.name });
  const [{ members, invites }, senders, mailboxes, defs] = await Promise.all([
    listTeam(ctx.tenantId), listSenders(ctx.tenantId), listGmailConnections(ctx.tenantId), listFieldDefs(ctx.tenantId),
  ]);
  const people = new Map<string, Person>();
  const row = (email: string) => {
    const k = email.toLowerCase();
    if (!people.has(k)) people.set(k, { email: k, name: null, inHubSpot: false });
    return people.get(k)!;
  };
  for (const m of members) Object.assign(row(m.email), { name: m.name || null, memberId: m.id, userId: m.userId, role: m.role, joinedAt: m.joinedAt.toISOString() });
  for (const s of senders.filter(s => s.active)) {
    const p = row(s.email);
    Object.assign(p, { inHubSpot: true, senderId: s.id, bookingLink: s.bookingLink, fields: s.fields ?? {}, name: p.name ?? s.name });
  }
  for (const m of mailboxes) { const p = people.get(m.externalAccountId.toLowerCase()); if (p) p.mailbox = { id: m.id, status: m.status, userId: m.userId, provider: m.provider }; }
  const list = [...people.values()].sort((a, b) => (ORDER[a.role ?? ''] ?? 3) - (ORDER[b.role ?? ''] ?? 3) || (a.name ?? a.email).localeCompare(b.name ?? b.email));
  const orphans = mailboxes.filter(m => !people.has(m.externalAccountId.toLowerCase())).map(m => ({ id: m.id, email: m.externalAccountId, status: m.status, userId: m.userId }));

  const notice = sp.gmail === 'connected'
    ? { kind: 'info' as const, text: sp.unlinked ? 'Gmail connected, but no HubSpot user has this email address, so sequences won’t send from it yet. Use the same address as your HubSpot user.' : 'Gmail connected. Send yourself a test to check it works.' }
    : sp.gmail_error ? { kind: 'error' as const, text: GMAIL_ERRORS[sp.gmail_error] ?? GMAIL_ERRORS.failed! } : null;

  return <PeopleView mode={firstword ? 'firstword' : 'hubspot'} me={{ id: user.id, email: user.email.toLowerCase() }} myRole={role} googleReady={googleConfigured()} notice={notice}
    appUrl={(process.env.APP_URL ?? '').replace(/\/+$/, '')} people={list} orphans={orphans}
    invites={role === 'member' ? [] : invites.map(i => ({ id: i.id, email: i.email, role: i.role, expiresAt: i.expiresAt.toISOString() }))}
    senderFields={defs.filter(d => d.scope === 'sender').map(d => ({ key: d.key, label: d.label }))} />;
}

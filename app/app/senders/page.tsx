import { requireWorkspace } from '@/lib/auth/session';
import { listSenders } from '@/lib/sequences/store';
import { listGmailConnections } from '@/lib/integrations/google/connection';
import { googleConfigured } from '@/lib/integrations/google/config';
import { SendersView } from '@/components/senders';
import { listFieldDefs } from '@/lib/fields/store';

export const metadata = { title: 'Senders' };

const ERRORS: Record<string, string> = {
  denied: 'Gmail connection was cancelled.',
  expired: 'That connection attempt expired. Click Connect Gmail to try again.',
  missing_scope: 'Google didn’t give permission to send email. Connect again and tick the box that lets Firstword send email for you.',
  unverified_email: 'Google says that email address isn’t verified. Verify it with Google, then connect again.',
  not_configured: 'Gmail isn’t set up on this server yet.',
  failed: 'Gmail couldn’t be connected. Try again.',
};

export default async function SendersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, role, ctx } = await requireWorkspace();
  const sp = await searchParams;
  const [senders, mailboxes, defs] = await Promise.all([listSenders(ctx.tenantId), listGmailConnections(ctx.tenantId), listFieldDefs(ctx.tenantId)]);
  const notice = sp.gmail === 'connected'
    ? { kind: 'info' as const, text: sp.unlinked ? 'Gmail connected, but no HubSpot user has this email address, so sequences won’t send from it yet. Use the same address as your HubSpot user.' : 'Gmail connected. Send yourself a test to check it works.' }
    : sp.gmail_error ? { kind: 'error' as const, text: ERRORS[sp.gmail_error] ?? ERRORS.failed! } : null;

  return (
    <SendersView
      me={{ id: user.id, email: user.email.toLowerCase() }}
      canManage={role !== 'member'}
      googleReady={googleConfigured()}
      notice={notice}
      senders={senders.map(s => ({ id: s.id, name: s.name, email: s.email.toLowerCase(), active: s.active, bookingLink: s.bookingLink, fields: s.fields ?? {} }))}
      senderFields={defs.filter(d => d.scope === 'sender').map(d => ({ key: d.key, label: d.label }))}
      mailboxes={mailboxes.map(m => ({ id: m.id, email: m.externalAccountId, status: m.status, userId: m.userId, lastError: m.lastError }))}
    />
  );
}

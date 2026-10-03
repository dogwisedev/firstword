import { count, and, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { hubspotConfigured } from '@/lib/integrations/hubspot/config';
import { DisconnectHubSpotButton } from '@/components/hubspot-connection';
import { listGmailConnections } from '@/lib/integrations/google/connection';

export const metadata = { title: 'Home' };

const HUBSPOT_ERRORS: Record<string, string> = {
  denied: 'HubSpot connection was cancelled.',
  expired: 'That connection attempt expired. Click Connect HubSpot to try again.',
  forbidden: 'Only workspace owners and admins can connect HubSpot.',
  not_configured: 'HubSpot isn’t set up on this server yet.',
  portal_taken: 'That HubSpot account is already connected to another Firstword workspace.',
  other_portal: 'This workspace is connected to a different HubSpot account. Disconnect it first.',
  missing_scopes: 'HubSpot didn’t grant every permission Firstword needs. Connect again and approve all of them.',
  failed: 'HubSpot couldn’t be connected. Try again.',
};

export default async function AppHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, role, ctx } = await requireWorkspace();
  const sp = await searchParams;
  const first = user.name?.split(' ')[0];
  const canManage = role !== 'member';

  const hubspot = await getHubSpotConnection(ctx.tenantId);
  const myGmail = (await listGmailConnections(ctx.tenantId)).find(m => m.userId === user.id);
  const senderCount = hubspot
    ? (await db().select({ n: count() }).from(schema.senders)
        .where(and(eq(schema.senders.tenantId, ctx.tenantId), eq(schema.senders.active, true))))[0]?.n ?? 0
    : 0;
  const hubDomain = (hubspot?.meta as { hubDomain?: string } | undefined)?.hubDomain;

  const notice = sp.hubspot === 'connected'
    ? { kind: 'info', text: senderCount === 1 ? 'HubSpot connected. 1 user imported as a sender.' : `HubSpot connected. ${senderCount} users imported as senders.` }
    : sp.hubspot_error ? { kind: 'error', text: HUBSPOT_ERRORS[sp.hubspot_error] ?? HUBSPOT_ERRORS.failed! } : null;

  return (
    <main className="page">
      <header>
        <h1>{first ? `Welcome, ${first}` : 'Welcome'}</h1>
        <p>Connect your tools to start your first sequence. HubSpot comes first: it&apos;s where your leads and deals live.</p>
      </header>
      {notice && <p className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
      <ol className="setup">
        <li data-done={hubspot?.status === 'active' ? '' : undefined}>
          <h3>{hubspot ? 'HubSpot' : 'Connect HubSpot'}</h3>
          {hubspot?.status === 'active' && <p>Connected to {hubDomain ?? `portal ${hubspot.externalAccountId}`}. {senderCount} {senderCount === 1 ? 'sender' : 'senders'}.</p>}
          {hubspot?.status === 'needs_reauth' && <p className="text-error">HubSpot stopped accepting Firstword’s access. Reconnect to resume sending.</p>}
          {!hubspot && <p>Lets Firstword read contacts and deals, and log every message on the contact&apos;s timeline.</p>}
          {canManage && hubspotConfigured() && (hubspot?.status === 'active'
            ? <DisconnectHubSpotButton />
            : <a className="btn btn-primary" href="/api/connections/hubspot/start">{hubspot ? 'Reconnect' : 'Connect HubSpot'}</a>)}
          {!canManage && !hubspot && <p>Ask a workspace owner or admin to connect HubSpot.</p>}
        </li>
        <li>
          <h3>Connect Quo</h3>
          <p>Sends texts from your team&apos;s Quo numbers.</p>
          <button className="btn btn-secondary" disabled>Coming soon</button>
        </li>
        <li data-done={myGmail?.status === 'active' ? '' : undefined}>
          <h3>{myGmail ? 'Your Gmail' : 'Connect your Gmail'}</h3>
          <p>{myGmail?.status === 'active' ? `Connected as ${myGmail.externalAccountId}.` : myGmail ? 'Needs reconnecting.' : 'Sends emails from your own address, so replies come straight to you.'}</p>
          <a className="btn btn-secondary" href="/app/senders">{myGmail?.status === 'active' ? 'Manage' : myGmail ? 'Reconnect' : 'Connect Gmail'}</a>
        </li>
      </ol>
    </main>
  );
}

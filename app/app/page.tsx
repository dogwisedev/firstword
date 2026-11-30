// Home: the three things a workspace needs. Where customer information comes from, which
// address emails come from, and which number texts come from.
import { and, count, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { getHubSpotConnection } from '@/lib/integrations/hubspot/connection';
import { hubspotConfigured } from '@/lib/integrations/hubspot/config';
import { listGmailConnections } from '@/lib/integrations/google/connection';
import { googleConfigured } from '@/lib/integrations/google/config';
import { sourceOf } from '@/lib/contacts/source';
import { getQuo } from '@/lib/integrations/quo/connection';
import { syncStateOf } from '@/lib/integrations/quo/contacts';
import { UseQuoContactsButton } from '@/components/quo-contacts';
import { DisconnectHubSpotButton } from '@/components/hubspot-connection';
import { UseSpreadsheetButton } from '@/components/setup';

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

type Option = { name: string; text: React.ReactNode; state: 'on' | 'available' | 'off' | 'soon'; action?: React.ReactNode };

function Section({ title, question, options }: { title: string; question: string; options: Option[] }) {
  return (
    <section className="setup-section">
      <header><h2>{title}</h2><p>{question}</p></header>
      <div className="choice-grid">
        {options.map(o => (
          <div key={o.name} className={`choice-card is-${o.state}`}>
            <div className="choice-head"><strong>{o.name}</strong>
              {o.state === 'on' && <span className="badge badge-active">In use</span>}
              {o.state === 'soon' && <span className="badge">Coming soon</span>}</div>
            <p>{o.text}</p>
            {o.action}
          </div>
        ))}
      </div>
    </section>
  );
}

export default async function AppHome({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, role, ctx } = await requireWorkspace();
  const sp = await searchParams;
  const first = user.name?.split(' ')[0];
  const admin = role !== 'member';
  const source = sourceOf(ctx);
  const [hubspot, mailboxes, contactCount, quo] = await Promise.all([
    getHubSpotConnection(ctx.tenantId), listGmailConnections(ctx.tenantId),
    db().select({ n: count() }).from(schema.contacts).where(eq(schema.contacts.tenantId, ctx.tenantId)).then(r => r[0]?.n ?? 0),
    getQuo(ctx.tenantId),
  ]);
  const senders = hubspot ? (await db().select({ n: count() }).from(schema.senders).where(and(eq(schema.senders.tenantId, ctx.tenantId), eq(schema.senders.active, true))))[0]?.n ?? 0 : 0;
  const myGmail = mailboxes.find(m => m.userId === user.id && m.provider === 'google');
  const mySmtp = mailboxes.find(m => m.userId === user.id && m.provider === 'smtp');
  const hubDomain = (hubspot?.meta as { hubDomain?: string } | undefined)?.hubDomain;

  const notice = sp.hubspot === 'connected'
    ? { kind: 'info', text: senders === 1 ? 'HubSpot connected. 1 user imported as a sender.' : `HubSpot connected. ${senders} users imported as senders.` }
    : sp.hubspot_error ? { kind: 'error', text: HUBSPOT_ERRORS[sp.hubspot_error] ?? HUBSPOT_ERRORS.failed! } : null;

  const hubspotOption: Option = source === 'firstword'
    ? { name: 'HubSpot', state: 'off', text: 'Not used: this workspace keeps its contacts in Firstword.' }
    : hubspot?.status === 'active'
      ? { name: 'HubSpot', state: 'on', text: <>Connected to {hubDomain ?? `portal ${hubspot.externalAccountId}`}. Contacts stay in HubSpot and Firstword reads them as they change.</>, action: admin ? <DisconnectHubSpotButton /> : undefined }
      : hubspot ? { name: 'HubSpot', state: 'available', text: 'HubSpot stopped accepting Firstword’s access. Reconnect to keep sending.', action: admin ? <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/hubspot/start">Reconnect</a> : undefined }
      : { name: 'HubSpot', state: 'available', text: 'Your contacts and deals stay in HubSpot. Firstword reads them and logs every message on the timeline.',
          action: admin && hubspotConfigured() ? <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/hubspot/start">Connect HubSpot</a> : undefined };
  const sheetOption: Option = source === 'firstword'
    ? { name: 'Spreadsheet', state: 'on', text: <>Your contacts live in Firstword: {contactCount.toLocaleString()} so far. Upload Excel or CSV files, or add people by hand.</>, action: <a className="btn btn-secondary btn-sm btn-auto" href="/app/contacts">Open contacts</a> }
    : source === 'hubspot'
      ? { name: 'Spreadsheet', state: 'off', text: 'Not used while your contacts come from HubSpot.' }
      : { name: 'Spreadsheet', state: 'available', text: 'Upload an Excel or CSV file, or a Google Sheet. Firstword keeps the contact list for you.', action: admin ? <UseSpreadsheetButton /> : undefined };

  const quoSync = syncStateOf(quo?.meta as unknown as Record<string, unknown> | undefined);
  const quoContactsOption: Option = source === 'hubspot'
    ? { name: 'Quo', state: 'off', text: 'Not used while your contacts come from HubSpot.' }
    : !quo ? { name: 'Quo', state: 'available', text: 'Use the contacts already in your Quo workspace. They stay in step automatically.',
        action: admin ? <a className="btn btn-primary btn-sm btn-auto" href="/app/connections/quo">Connect Quo</a> : undefined }
    : quoSync.enabled ? { name: 'Quo', state: 'on', text: <>Your Quo contacts{typeof quoSync.total === 'number' ? <> ({quoSync.total.toLocaleString()})</> : null} sync every 30 minutes.{quoSync.error ? ' The last sync had a problem.' : ''}</>,
        action: <a className="btn btn-secondary btn-sm btn-auto" href="/app/connections/quo">Manage</a> }
    : { name: 'Quo', state: 'available', text: 'Use the contacts already in your Quo workspace. They stay in step automatically.', action: admin && quo.status === 'active' ? <UseQuoContactsButton /> : undefined };

  return (
    <main className="page page-wide">
      <header className="page-head"><div>
        <h1>{first ? `Welcome, ${first}` : 'Welcome'}</h1>
        <p>Three things to set up, then you can turn on your first sequence.</p>
      </div></header>
      {notice && <p className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
      {!admin && !source && <p className="notice notice-info">Ask a workspace owner or admin to choose where customer information comes from.</p>}

      <Section title="Customer data" question="Where should we get your customer information?" options={[
        hubspotOption, sheetOption,
        quoContactsOption,
      ]} />
      <Section title="Email" question="Which address should emails come from?" options={[
        myGmail?.status === 'active'
          ? { name: 'Gmail', state: 'on', text: <>Sending as {myGmail.externalAccountId}. Each person on your team connects their own.</>, action: <a className="btn btn-secondary btn-sm btn-auto" href="/app/team">Manage</a> }
          : { name: 'Gmail', state: 'available', text: myGmail ? 'Your Gmail needs reconnecting.' : 'Send from your own Gmail or Google Workspace address, so replies come straight to you.',
              // Straight to Google: Team is for managing, not the only way in.
              action: googleConfigured() ? <a className="btn btn-primary btn-sm btn-auto" href="/api/connections/google/start">{myGmail ? 'Reconnect' : 'Connect Gmail'}</a> : undefined },
        mySmtp ? { name: 'Other email', state: mySmtp.status === 'active' ? 'on' : 'available', text: mySmtp.status === 'active' ? <>Sending as {mySmtp.externalAccountId} through your email provider.</> : 'Your email provider stopped accepting the password.',
            action: <a className={`btn btn-sm btn-auto ${mySmtp.status === 'active' ? 'btn-secondary' : 'btn-primary'}`} href="/app/connections/email">{mySmtp.status === 'active' ? 'Manage' : 'Reconnect'}</a> }
          : { name: 'Other email', state: 'available', text: 'Any other mailbox with SMTP settings: DonDominio, IONOS, Zoho, GoDaddy email and more.',
            action: <a className="btn btn-secondary btn-sm btn-auto" href="/app/connections/email">Connect</a> },
        { name: 'Outlook', state: 'soon', text: 'Microsoft 365, Outlook.com and Hotmail.' },
      ]} />
      <Section title="Text messages" question="Which number should texts come from?" options={[
        quo ? { name: 'Quo', state: quo.status === 'active' ? 'on' : 'available',
            text: quo.status === 'active' ? <>Sending from {quo.meta.numbers.length} Quo {quo.meta.numbers.length === 1 ? 'number' : 'numbers'}. Replies and STOP come back automatically.</> : 'Quo stopped accepting Firstword’s key. Reconnect to keep texting.',
            action: <a className={`btn btn-sm btn-auto ${quo.status === 'active' ? 'btn-secondary' : 'btn-primary'}`} href="/app/connections/quo">{quo.status === 'active' ? 'Manage' : 'Reconnect'}</a> }
          : { name: 'Quo', state: 'available', text: 'Send from your team’s Quo numbers. Replies stop the sequence, and STOP opts people out.',
            action: admin ? <a className="btn btn-primary btn-sm btn-auto" href="/app/connections/quo">Connect Quo</a> : undefined },
      ]} />
    </main>
  );
}

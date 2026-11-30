import Link from 'next/link';
import { and, eq } from 'drizzle-orm';
import { requireWorkspace } from '@/lib/auth/session';
import { db, schema } from '@/lib/core/db';
import { SmtpForm } from '@/components/smtp-form';

export const metadata = { title: 'Connect your email' };

export default async function EmailConnectPage() {
  const { user, ctx } = await requireWorkspace();
  const C = schema.connections;
  const mine = (await db().select().from(C).where(and(eq(C.tenantId, ctx.tenantId), eq(C.provider, 'smtp'), eq(C.userId, user.id))).limit(1))[0];
  const meta = (mine?.meta ?? {}) as { host?: string; port?: number; imap?: { host?: string; port?: number; lastCheckAt?: string; error?: string | null } | null };
  return (
    <main className="page">
      <header className="page-head"><div><p><Link href="/app/team">← Team</Link></p><h1>Connect your email</h1>
        <p>For mailboxes that aren’t Gmail, like DonDominio, IONOS, Zoho or GoDaddy email. Emails go out from your own address through your provider, so replies come straight back to you.</p></div></header>
      {mine && <p className={`notice ${mine.status === 'active' ? 'notice-info' : 'notice-error'}`}>
        {mine.status === 'active' ? <>Connected: <strong>{mine.externalAccountId}</strong>. {meta.imap?.host ? (meta.imap.error ? <>Replies: {meta.imap.error}</> : <>Replies are detected{meta.imap.lastCheckAt ? <>, last checked {new Date(meta.imap.lastCheckAt).toLocaleString([], { timeStyle: 'short', dateStyle: 'medium' })}</> : null}.</>) : 'Replies aren’t detected: add your incoming server below.'} Update the settings if they change.</> : <>Your provider stopped accepting the password for <strong>{mine.externalAccountId}</strong>. Enter it again to reconnect.</>}</p>}
      <section className="card">
        <SmtpForm initial={{ email: mine?.externalAccountId ?? user.email, host: meta.host ?? '', port: meta.port ?? 465, imapHost: meta.imap?.host ?? '', imapPort: meta.imap?.port ?? 993 }} />
      </section>
      <section className="card">
        <h2>Where to find these settings</h2>
        <p>In your email provider’s control panel or help pages, look for <strong>SMTP</strong> and <strong>IMAP</strong>, <strong>outgoing and incoming servers</strong>, or <strong>settings for email apps</strong> (the same ones you’d put into Outlook or Apple Mail). The username is usually your full email address and the password is your mailbox password, or an app password if your provider uses those.</p>
        <p className="hint">Firstword logs in to check the settings before saving them. The password is stored encrypted and used only to send your sequence emails. Emails sent this way don’t appear in your mail app’s Sent folder; Firstword’s Activity shows everything that was sent.</p>
      </section>
    </main>
  );
}

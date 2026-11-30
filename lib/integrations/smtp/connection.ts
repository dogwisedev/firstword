// lib/integrations/smtp/connection.ts — sending from any mailbox with SMTP (DonDominio, IONOS,
// Zoho, GoDaddy email…): the person enters their mailbox's outgoing-server settings once.
//
// Safety: Firstword's servers connect to the host the user typed, so only email ports are
// allowed, the host must resolve to a public address, and the connection goes to that exact
// address (TLS still checks the certificate against the host name).
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import nodemailer from 'nodemailer';
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { encrypt, decrypt } from '../../core/crypto';
import { buildMime, formatAddress, type Mail } from '../google/mime';

const C = schema.connections;
const ctxOf = (c: { tenantId: string; id: string }) => `${c.tenantId}:${c.id}`;
export const SMTP_PORTS = [465, 587, 2525] as const;
export type SmtpSettings = { host: string; port: number; username: string; password: string };
export class SmtpError extends Error {
  constructor(public kind: 'auth' | 'connect' | 'tls' | 'rejected' | 'temporary' | 'blocked', message: string, public permanent = false) { super(message); }
}

export function privateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb');
  }
  const [a = 0, b = 0] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

export async function safeAddress(host: string): Promise<string> {
  if (!/^[a-z0-9.-]{3,253}$/i.test(host) || !host.includes('.')) throw new SmtpError('connect', 'Enter the outgoing server name, like smtp.yourprovider.com.', true);
  let ip: string;
  try { ip = isIP(host) ? host : (await lookup(host)).address; }
  catch { throw new SmtpError('connect', `Couldn’t find a server called ${host}. Check the name in your email provider’s settings.`, true); }
  if (privateAddress(ip) && !process.env.SMTP_ALLOW_PRIVATE) throw new SmtpError('blocked', 'That server address isn’t allowed.', true);
  return ip;
}

/** Turns nodemailer's errors into plain explanations. */
export function explain(err: unknown): SmtpError {
  const e = err as { code?: string; responseCode?: number; message?: string };
  const msg = (e.message ?? '').slice(0, 200);
  if (e instanceof SmtpError) return e;
  if (e.code === 'EAUTH' || e.responseCode === 535 || e.responseCode === 534) return new SmtpError('auth', 'Your email provider didn’t accept that username and password.', true);
  if (/certificate|self.signed|altnames|SSL|TLS/i.test(msg) || e.code === 'ESOCKET' && /ssl|tls/i.test(msg)) return new SmtpError('tls', 'The secure connection failed. Check the server name matches your provider’s settings, and try the other port (465 or 587).', true);
  if (e.code === 'ECONNECTION' || e.code === 'ETIMEDOUT' || e.code === 'EDNS' || e.code === 'ECONNREFUSED' || e.code === 'ESOCKET') return new SmtpError('connect', 'Couldn’t reach that server. Check the server name and port.', false);
  if (e.responseCode && e.responseCode >= 500) return new SmtpError('rejected', `The server refused the email: ${msg}`, true);
  return new SmtpError('temporary', msg || 'The email server had a problem.', false);
}

async function transport(s: SmtpSettings) {
  const ip = await safeAddress(s.host);
  return nodemailer.createTransport({
    host: ip, port: s.port, secure: s.port === 465, requireTLS: s.port !== 465,
    auth: { user: s.username, pass: s.password },
    tls: { servername: isIP(s.host) ? undefined : s.host, minVersion: 'TLSv1.2', rejectUnauthorized: !process.env.SMTP_ALLOW_PRIVATE },
    connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 30_000,
  });
}

/** Checks the settings by logging in, then saves the mailbox (password encrypted) and links the sender. */
export async function connectSmtp(input: { tenantId: string; userId: string; email: string; imapHost?: string; imapPort?: number } & SmtpSettings) {
  const email = input.email.trim().toLowerCase();
  const settings = { host: input.host.trim().toLowerCase(), port: input.port, username: input.username.trim(), password: input.password };
  const t = await transport(settings);
  try { await t.verify(); } catch (err) { throw explain(err); } finally { t.close(); }
  // Optional: the incoming server, for spotting replies. Same username and password.
  const imapHost = input.imapHost?.trim().toLowerCase() || null, imapPort = input.imapPort ?? 993;
  if (imapHost) { const { verifyImap } = await import('./imap'); await verifyImap({ host: imapHost, port: imapPort, username: settings.username, password: settings.password }); }

  const existing = (await db().select().from(C).where(and(eq(C.tenantId, input.tenantId), eq(C.provider, 'smtp'), eq(C.externalAccountId, email))).limit(1))[0];
  const id = existing?.id ?? crypto.randomUUID();
  const values = { userId: input.userId, accessTokenEnc: encrypt(JSON.stringify(settings), ctxOf({ tenantId: input.tenantId, id })),
    status: 'active' as const, lastError: null, lastErrorAt: null, meta: { email, host: settings.host, port: settings.port,
      connectedAt: existing ? (existing.meta as { connectedAt?: string }).connectedAt ?? new Date().toISOString() : new Date().toISOString(),
      // Keep the inbox position when the same incoming server is saved again.
      imap: imapHost ? { ...(((existing?.meta as { imap?: { host?: string; port?: number } })?.imap?.host === imapHost && (existing?.meta as { imap?: { port?: number } })?.imap?.port === imapPort) ? (existing!.meta as { imap: object }).imap : {}), host: imapHost, port: imapPort, error: null } : null } };
  await db().insert(C).values({ id, tenantId: input.tenantId, provider: 'smtp', externalAccountId: email, ...values })
    .onConflictDoUpdate({ target: [C.tenantId, C.provider, C.externalAccountId], set: values });
  const linked = await db().update(schema.senders).set({ mailboxConnectionId: id })
    .where(and(eq(schema.senders.tenantId, input.tenantId), sql`lower(${schema.senders.email}) = ${email}`)).returning({ id: schema.senders.id });
  return { id, email, linkedSender: linked.length > 0 };
}

/** Sends one email through the mailbox's own server. */
export async function sendViaSmtp(box: typeof C.$inferSelect, mail: Omit<Mail, 'from'> & { fromName?: string | null }) {
  const s = JSON.parse(decrypt(box.accessTokenEnc!, ctxOf(box))) as SmtpSettings;
  const domain = box.externalAccountId.split('@')[1] ?? 'firstword.io';
  const messageId = `<${crypto.randomUUID()}@${domain}>`;
  // Gmail adds these itself; a raw SMTP send must include them.
  const raw = `Date: ${new Date().toUTCString().replace('GMT', '+0000')}\r\nMessage-ID: ${messageId}\r\n` + buildMime({ ...mail, from: formatAddress(box.externalAccountId, mail.fromName) });
  const t = await transport(s);
  try {
    await t.sendMail({ envelope: { from: box.externalAccountId, to: [mail.to] }, raw });
    return { id: messageId };
  } catch (err) { throw explain(err); }
  finally { t.close(); }
}

export async function markSmtpBroken(box: typeof C.$inferSelect, reason: string) {
  await db().update(C).set({ status: 'needs_reauth', lastError: reason, lastErrorAt: new Date() }).where(eq(C.id, box.id));
}

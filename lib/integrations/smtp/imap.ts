// lib/integrations/smtp/imap.ts — spotting replies in an SMTP mailbox's inbox (IMAP).
//
// Privacy: only the headers of NEW messages are fetched (sender, In-Reply-To, References,
// and the flags that mark automatic replies). Message bodies are never downloaded, and
// nothing from the inbox is stored except "this person replied".
import { isIP } from 'node:net';
import { ImapFlow } from 'imapflow';
import { safeAddress, SmtpError } from './connection';

export const IMAP_PORTS = [993, 143] as const;
export type ImapSettings = { host: string; port: number; username: string; password: string };
export type IncomingHeader = { uid: number; from: string; subject: string; refs: string[]; automatic: boolean };

async function client(s: ImapSettings) {
  const ip = await safeAddress(s.host);
  return new ImapFlow({
    host: ip, port: s.port, secure: s.port === 993, doSTARTTLS: s.port === 143 ? true : undefined,
    auth: { user: s.username, pass: s.password }, logger: false,
    tls: { servername: isIP(s.host) ? undefined : s.host, minVersion: 'TLSv1.2', rejectUnauthorized: !process.env.SMTP_ALLOW_PRIVATE },
    connectionTimeout: 15_000, greetingTimeout: 10_000, socketTimeout: 30_000,
  });
}

function explainImap(err: unknown): SmtpError {
  const e = err as { authenticationFailed?: boolean; responseText?: string; code?: string; message?: string };
  if (err instanceof SmtpError) return err;
  if (e.authenticationFailed || /AUTHENTICATIONFAILED|invalid credentials|login failed/i.test(`${e.responseText} ${e.message}`))
    return new SmtpError('auth', 'Your email provider didn’t accept that username and password for incoming mail.', true);
  if (/certificate|self.signed|altnames|SSL|TLS/i.test(e.message ?? '')) return new SmtpError('tls', 'The secure connection to the incoming server failed. Check the server name and try the other port (993 or 143).', true);
  if (e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED' || e.code === 'ETIMEDOUT' || e.code === 'ConnectionTimeout' || e.code === 'NoConnection') return new SmtpError('connect', 'Couldn’t reach the incoming server. Check its name and port.', false);
  return new SmtpError('temporary', (e.message ?? 'The incoming server had a problem.').slice(0, 200), false);
}

export async function verifyImap(s: ImapSettings): Promise<void> {
  const c = await client(s);
  try { await c.connect(); await c.logout(); } catch (err) { try { c.close(); } catch { /* closed */ } throw explainImap(err); }
}

const AUTO_SUBJECT = /^\s*(auto(matic)?[ -]?reply|out of (the )?office|respuesta autom[aá]tica|fuera de la oficina|r[ée]ponse automatique|absence|abwesenheit|automatische antwort|risposta automatica)/i;
const BOUNCE_FROM = /^(mailer-daemon|postmaster)@/i;

/** Raw header block → the few headers we need (folded lines joined). */
export function parseHeaders(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const i = line.indexOf(':'); if (i < 1) continue;
    out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}

export function isAutomatic(h: Record<string, string>, subject: string, from: string): boolean {
  const auto = (h['auto-submitted'] ?? 'no').toLowerCase();
  return auto !== 'no' || 'x-autoreply' in h || 'x-autorespond' in h || /auto_reply|bulk|junk|list/i.test(h['precedence'] ?? '')
    || AUTO_SUBJECT.test(subject) || BOUNCE_FROM.test(from);
}

export const messageIdsIn = (value: string | undefined) => [...(value ?? '').matchAll(/<[^<>\s]+>/g)].map(m => m[0]);

/**
 * New messages since lastUid. The first check (or a mailbox the provider renumbered) just
 * records where the inbox is now, so older mail never counts as a reply.
 */
export async function fetchNewHeaders(s: ImapSettings, state: { uidValidity?: string; lastUid?: number }, limit = 300):
  Promise<{ uidValidity: string; lastUid: number; messages: IncomingHeader[] }> {
  const c = await client(s);
  try {
    await c.connect();
    const lock = await c.getMailboxLock('INBOX');
    try {
      const box = c.mailbox as { uidValidity: bigint; uidNext: number };
      const uidValidity = String(box.uidValidity), top = Math.max(0, box.uidNext - 1);
      if (state.uidValidity !== uidValidity || state.lastUid === undefined) return { uidValidity, lastUid: top, messages: [] };
      if (top <= state.lastUid) return { uidValidity, lastUid: state.lastUid, messages: [] };
      const messages: IncomingHeader[] = [];
      for await (const m of c.fetch(`${state.lastUid + 1}:*`, { uid: true, envelope: true,
        headers: ['in-reply-to', 'references', 'auto-submitted', 'x-autoreply', 'x-autorespond', 'precedence'] }, { uid: true })) {
        if (m.uid <= state.lastUid) continue;   // "n:*" always returns the newest message, even when it's older than n
        const from = (m.envelope?.from?.[0]?.address ?? '').toLowerCase(), subject = m.envelope?.subject ?? '';
        const h = parseHeaders(m.headers ? m.headers.toString('utf8') : '');
        messages.push({ uid: m.uid, from, subject, refs: [...messageIdsIn(h['in-reply-to']), ...messageIdsIn(h['references'])], automatic: isAutomatic(h, subject, from) });
        if (messages.length >= limit) break;
      }
      const lastUid = messages.length ? Math.max(...messages.map(m => m.uid)) : top;
      return { uidValidity, lastUid, messages };
    } finally { lock.release(); }
  } catch (err) { throw explainImap(err); }
  finally { try { await c.logout(); } catch { /* already closed */ } }
}

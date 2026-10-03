// lib/integrations/google/mime.ts — builds the raw email Gmail's API sends: plain text and
// HTML versions, encoded so any language and emoji survive, plus one-click unsubscribe headers.

/** Header values can never contain line breaks: that's how header injection works. */
const clean = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();
const ascii = (v: string) => /^[\x20-\x7e]*$/.test(v);
const encodeWord = (v: string) => (ascii(v) ? v : `=?UTF-8?B?${Buffer.from(v, 'utf8').toString('base64')}?=`);

export function formatAddress(email: string, name?: string | null): string {
  const e = clean(email);
  if (!/^[^\s<>@,;"]+@[^\s<>@,;"]+$/.test(e)) throw new Error(`Invalid email address: ${e}`);
  const n = name ? clean(name) : '';
  if (!n) return e;
  return ascii(n) ? `"${n.replace(/["\\]/g, '\\$&')}" <${e}>` : `${encodeWord(n)} <${e}>`;
}

const wrap76 = (b64: string) => b64.replace(/.{1,76}/g, '$&\r\n').trimEnd();

export type Mail = {
  from: string; to: string; subject: string; text: string; html?: string | null;
  replyTo?: string; unsubscribeUrl?: string; unsubscribeMailto?: string;
  headers?: Record<string, string>;
};

export function buildMime(m: Mail): string {
  const boundary = `fw_${crypto.randomUUID().replace(/-/g, '')}`;
  const head: string[] = [
    `From: ${m.from}`,
    `To: ${m.to}`,
    `Subject: ${encodeWord(clean(m.subject))}`,
    'MIME-Version: 1.0',
  ];
  if (m.replyTo) head.push(`Reply-To: ${m.replyTo}`);
  const unsub = [m.unsubscribeUrl && `<${clean(m.unsubscribeUrl)}>`, m.unsubscribeMailto && `<mailto:${clean(m.unsubscribeMailto)}>`].filter(Boolean);
  if (unsub.length) head.push(`List-Unsubscribe: ${unsub.join(', ')}`);
  if (m.unsubscribeUrl) head.push('List-Unsubscribe-Post: List-Unsubscribe=One-Click');
  for (const [k, v] of Object.entries(m.headers ?? {})) if (/^X-[A-Za-z0-9-]+$/.test(k)) head.push(`${k}: ${clean(v)}`);

  const part = (type: string, body: string) =>
    `--${boundary}\r\nContent-Type: ${type}; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap76(Buffer.from(body, 'utf8').toString('base64'))}\r\n`;

  if (!m.html) {
    head.push('Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64');
    return `${head.join('\r\n')}\r\n\r\n${wrap76(Buffer.from(m.text, 'utf8').toString('base64'))}\r\n`;
  }
  head.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
  return `${head.join('\r\n')}\r\n\r\n${part('text/plain', m.text)}${part('text/html', m.html)}--${boundary}--\r\n`;
}

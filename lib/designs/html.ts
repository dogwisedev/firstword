// lib/designs/html.ts — making customer HTML safe to store and preview, its plain-text
// version, and the starter design.

/**
 * Email clients ignore scripts, forms and frames, and in our own previews they'd be a
 * security risk, so they're removed on save. Previews also render in sandboxed iframes.
 */
export function sanitizeEmailHtml(html: string): string {
  return html
    .replace(/<(script|iframe|object|embed|applet|frameset)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|iframe|object|embed|applet|frame|frameset|base|meta\s+http-equiv)\b[^>]*\/?>/gi, '')
    .replace(/<\/?form\b[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Quoted (spaces allowed inside the quotes) and unquoted dangerous URLs.
    .replace(/(href|src|action)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"')
    .replace(/(href|src|action)\s*=\s*(?:javascript|vbscript|data:text\/html)[^\s>]*/gi, '$1="#"');
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', copy: '©', reg: '®' };
function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
    if (e[0] === '#') { const n = e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** The plain-text part sent alongside the HTML. Links keep their address in brackets. */
export function htmlToText(html: string): string {
  let s = html
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
      const label = decode(inner.replace(/<[^>]+>/g, '')).trim();
      if (!label || /^(#|mailto:$)/.test(href)) return label;
      return label === href || label === href.replace(/^mailto:/, '') ? href : `${label} (${href})`;
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|tr|table|h[1-6]|ul|ol|blockquote|section)>/gi, '\n\n')
    .replace(/<\/td>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  s = decode(s).replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/** Pulls the parts the builder needs out of a full HTML document (styles + body). */
export function forBuilder(html: string): string {
  const styles = [...html.matchAll(/<style\b[^>]*>[\s\S]*?<\/style>/gi)].map(m => m[0]).join('\n');
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html.replace(/<\/?(html|head)\b[^>]*>/gi, '').replace(/<(title|meta|link)\b[^>]*>(<\/title>)?/gi, '');
  return `${styles}\n${body}`.trim();
}

export function starterHtml(brand: string): string {
  const b = brand.replace(/[<>&"]/g, '');
  return `<table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f2;padding:24px 0;font-family:Arial,Helvetica,sans-serif">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px">
<tr><td style="padding:28px 32px 0;font-size:20px;font-weight:bold;color:#18212b">${b}</td></tr>
<tr><td style="padding:20px 32px 0"><h1 style="margin:0;font-size:26px;line-height:1.25;color:#18212b">Hi {{contact.firstname | there}}, here's what's new</h1></td></tr>
<tr><td style="padding:16px 32px 0;font-size:16px;line-height:1.6;color:#3a4552">Write a short intro here. Say what you're offering and why it matters to them, in two or three sentences.</td></tr>
<tr><td style="padding:24px 32px 32px"><a href="{{sender.booking_link}}" style="display:inline-block;background:#1f7a5c;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold">Book a time</a></td></tr>
</table>
</td></tr>
</table>`;
}

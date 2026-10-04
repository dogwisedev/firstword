// lib/engine/render.ts — turning a step into the exact email that gets sent: fields filled
// in, links tracked, an open pixel, and (for marketing emails) the required footer.
import { TOKEN } from '../sequences/rules';

export type Values = { contact: Record<string, string | null | undefined>; deal: Record<string, string | null | undefined>; sender: Record<string, string | null | undefined> };

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** {{contact.firstname | there}} -> the value, or the fallback, or nothing. HTML-escaped when asked. */
export function fillFields(text: string, v: Values, html = false): string {
  return text.replace(new RegExp(TOKEN.source, 'gi'), (_m, ns: string, field: string, fallback?: string) => {
    const bag = v[ns.toLowerCase() as keyof Values] as Record<string, string | null | undefined> | undefined;
    const raw = bag?.[field.toLowerCase()];
    const value = raw != null && String(raw).trim() !== '' ? String(raw) : (fallback ?? '').trim();
    return html ? esc(value) : value;
  });
}

/** Which properties a set of templates needs from HubSpot. */
export function fieldsUsed(texts: string[]): { contact: string[]; deal: string[] } {
  const out = { contact: new Set<string>(), deal: new Set<string>() };
  for (const t of texts) for (const m of t.matchAll(new RegExp(TOKEN.source, 'gi'))) {
    const ns = m[1]!.toLowerCase(); if (ns === 'contact' || ns === 'deal') out[ns].add(m[2]!.toLowerCase());
  }
  return { contact: [...out.contact], deal: [...out.deal] };
}

/** A plain email's HTML version: the same words, paragraphs kept, links clickable. */
export function textToHtml(text: string): string {
  const linked = (s: string) => esc(s).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, u => `<a href="${u}">${u}</a>`);
  const paras = text.split(/\n{2,}/).map(p => `<p style="margin:0 0 1em">${linked(p).replace(/\n/g, '<br>')}</p>`).join('');
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#222">${paras}</div>`;
}

/** Sends every http(s) link through the click tracker, except unsubscribe links. */
export function trackLinks(html: string, track: (url: string) => string, skip: (url: string) => boolean): string {
  return html.replace(/(<a\b[^>]*?\bhref\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi, (m, pre: string, q: string, url: string) => {
    const real = url.replace(/&amp;/g, '&');
    return skip(real) ? m : `${pre}${q}${esc(track(real))}${q}`;
  });
}

export function addBeforeBodyEnd(html: string, extra: string): string {
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${extra}</body>`) : html + extra;
}

export function marketingFooter(o: { brand: string; address: string; unsubscribeUrl: string }) {
  const html = `<div style="padding:24px 16px;text-align:center;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;color:#6b7280">`
    + `${esc(o.brand)}<br>${esc(o.address).replace(/\n/g, '<br>')}<br><a href="${esc(o.unsubscribeUrl)}" style="color:#6b7280">Unsubscribe</a></div>`;
  const text = `\n\n--\n${o.brand}\n${o.address}\nUnsubscribe: ${o.unsubscribeUrl}`;
  return { html, text };
}

export const openPixel = (url: string) => `<img src="${esc(url)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`;

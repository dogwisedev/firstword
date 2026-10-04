// lib/designs/spamcheck.ts — a deliverability check for marketing emails. Advisory only:
// it never blocks saving. Each finding is something filters genuinely weigh, with a fix.
export type Finding = { level: 'high' | 'medium' | 'low'; message: string };
export type SpamReport = { score: number; findings: Finding[] };

const GMAIL_CLIP_BYTES = 102_400;
const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'buff.ly', 'is.gd', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 'rb.gy', 'tiny.cc', 'v.gd'];
const PHRASES = ['act now', 'limited time only', 'click here', 'risk free', 'risk-free', '100% free', 'no obligation', 'money back guarantee',
  'buy now', 'order now', 'last chance', "don't miss out", 'special promotion', 'no credit check', 'you have been selected',
  'call now', 'apply now', 'while supplies last', 'satisfaction guaranteed', 'lowest price', 'save big'];
const COST = { high: 25, medium: 10, low: 4 } as const;

const visible = (html: string) => html.replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/gi, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return null; } };

export function checkEmail(input: { subject?: string | null; html: string }): SpamReport {
  const f: Finding[] = [];
  const { html } = input;
  const subject = (input.subject ?? '').trim();
  const text = visible(html);
  const lower = `${subject} ${text}`.toLowerCase();

  const size = new TextEncoder().encode(html).length;
  if (size > GMAIL_CLIP_BYTES) f.push({ level: 'high', message: `The email is ${Math.round(size / 1024)} KB. Gmail cuts off anything over 102 KB, hiding the end and the unsubscribe link. Remove unused sections or images.` });

  const images = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  if (images.length && text.length < 200) f.push({ level: 'high', message: 'This email is mostly images with little text. Filters treat image-only emails as spam. Add a few sentences of real text.' });
  const noAlt = images.filter(i => !/\balt\s*=\s*["'][^"']+["']/i.test(i)).length;
  if (noAlt) f.push({ level: 'medium', message: `${noAlt} ${noAlt === 1 ? 'image has' : 'images have'} no description (alt text). Add one so the email still makes sense when images are blocked.` });

  const links = [...html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  const short = links.map(l => host(l[1]!)).filter((h): h is string => !!h && SHORTENERS.includes(h));
  if (short.length) f.push({ level: 'high', message: `Link shorteners (${[...new Set(short)].join(', ')}) are a strong spam signal. Use the full link.` });
  for (const [, href, inner] of links) {
    const shown = visible(inner!).match(/https?:\/\/[^\s]+|(?:www\.)[^\s]+/i)?.[0];
    const shownHost = shown && host(shown.startsWith('http') ? shown : `https://${shown}`);
    const realHost = host(href!);
    if (shownHost && realHost && shownHost !== realHost) { f.push({ level: 'high', message: `A link shows ${shownHost} but goes to ${realHost}. Filters flag this as phishing. Make the text match the link.` }); break; }
  }
  if (links.length > 25) f.push({ level: 'low', message: `${links.length} links is a lot for one email. Fewer, clearer links read better and look less like spam.` });
  if (/display\s*:\s*none|font-size\s*:\s*0(px)?\b|visibility\s*:\s*hidden/i.test(html)) f.push({ level: 'medium', message: 'Some content is hidden. Hidden text is a common spam trick; remove it unless it’s a preheader.' });

  const hits = PHRASES.filter(p => lower.includes(p));
  if (hits.length) f.push({ level: hits.length >= 3 ? 'medium' : 'low', message: `Phrases filters watch for: "${hits.join('", "')}". Say it more plainly.` });
  const words = text.split(/\s+/).filter(w => /^[A-Za-z]{4,}$/.test(w));
  const caps = words.filter(w => w === w.toUpperCase());
  if (words.length > 20 && caps.length / words.length > 0.2) f.push({ level: 'medium', message: 'A lot of the text is in capitals. It reads as shouting and raises spam scores.' });
  if ((text.match(/!/g) ?? []).length > 5) f.push({ level: 'low', message: 'Lots of exclamation marks. Two or three at most.' });

  if (!subject) f.push({ level: 'high', message: 'Add a subject line.' });
  else {
    if (/^(re|fwd?):/i.test(subject)) f.push({ level: 'high', message: 'Starting the subject with "Re:" or "Fwd:" when it isn’t a reply is deceptive, and filters penalise it.' });
    if (subject.length > 80) f.push({ level: 'low', message: 'Long subject lines get cut off on phones. Aim for under 60 characters.' });
    if (subject.length > 8 && subject === subject.toUpperCase() && /[A-Z]/.test(subject)) f.push({ level: 'medium', message: 'An all-capitals subject line looks like spam.' });
    if ((subject.match(/!/g) ?? []).length > 1) f.push({ level: 'low', message: 'Use at most one exclamation mark in the subject.' });
  }
  const broken = html.match(/\{\{[^}]*\}\}/g)?.filter(t => !/^\{\{\s*(contact|deal|sender|workspace)\.[a-z0-9_]+\s*(\|[^}]*)?\}\}$/i.test(t)) ?? [];
  if (broken.length) f.push({ level: 'high', message: `${[...new Set(broken)].join(', ')} ${broken.length === 1 ? 'isn’t a field' : 'aren’t fields'}, so ${broken.length === 1 ? 'it' : 'they'} would be sent as-is. Use fields like {{contact.firstname}}.` });

  const score = Math.max(0, 100 - f.reduce((n, x) => n + COST[x.level], 0));
  const order = { high: 0, medium: 1, low: 2 };
  return { score, findings: f.sort((a, b) => order[a.level] - order[b.level]) };
}

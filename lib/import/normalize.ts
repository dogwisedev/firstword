// lib/import/normalize.ts — turning messy spreadsheets into clean contacts. Used in the
// browser (for the preview) and again on the server (which never trusts the browser).
// Nothing important is changed silently: every clean-up is listed on the review screen,
// and guesses (like email typos) are only suggested, never applied.
import { normalizeEmail, normalizePhone } from '../contacts/clean';
import { fieldKey } from '../fields/rules';

export type Target = 'email' | 'phone' | 'firstName' | 'lastName' | 'fullName' | 'owner' | 'custom' | 'skip';
export type Mapping = { index: number; header: string; target: Target; key?: string };
export type CleanRow = {
  line: number;                               // row number as people see it in Excel
  email: string | null; phone: string | null; firstName: string | null; lastName: string | null; owner: string | null;
  fields: Record<string, string>;
  changes: string[];                          // what was tidied
  problems: string[];                         // what needs a look
  suggestion?: string;                        // a likely email typo fix, e.g. jo@gmail.com
};
export const TARGET_LABEL: Record<Target, string> = {
  email: 'Email', phone: 'Phone', firstName: 'First name', lastName: 'Last name', fullName: 'Full name (split it)',
  owner: 'Owner (team member’s email or name)', custom: 'Keep as a field', skip: 'Don’t import',
};

// ── Column names people actually use ─────────────────────────────────────────
const SYNONYMS: [Target, RegExp][] = [
  ['email', /^(e[\s-]?mail|email ?address|e-?mail ?addr|mail|correo|contact ?email|work ?email|primary ?email)$/],
  ['phone', /^(phone|phone ?(number|no\.?|#)?|tel|telephone|mobile|mobile ?(phone|number|no\.?)|cell|cell ?(phone|number)|cellphone|contact ?(number|phone)|ph|ph ?#|number|whatsapp|sms)$/],
  ['firstName', /^(first|first ?name|firstname|given ?name|forename|fname|first_name|nombre)$/],
  ['lastName', /^(last|last ?name|lastname|surname|family ?name|lname|last_name|apellido)$/],
  ['fullName', /^(name|full ?name|fullname|customer|customer ?name|client|client ?name|contact|contact ?name|lead|lead ?name|homeowner)$/],
  ['owner', /^(owner|rep|sales ?rep|assigned ?to|salesperson|tech|technician|agent|account ?manager)$/],
];
const tidyHeader = (h: string) => h.toLowerCase().replace(/[*:._]/g, ' ').replace(/\s+/g, ' ').trim();

/** The real header row: skips title rows and blanks at the top (looks at the first 10 rows). */
export function findHeaderRow(rows: unknown[][]): number {
  let best = 0, bestScore = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const cells = (rows[i] ?? []).map(cellText).filter(Boolean);
    if (cells.length < 2) continue;
    const words = cells.filter(c => !/^[\d\s$.,+()\-/]+$/.test(c) && !c.includes('@')).length;
    const known = cells.filter(c => SYNONYMS.some(([, re]) => re.test(tidyHeader(c)))).length;
    const score = known * 10 + words - (cells.length - words) * 2;
    if (score > bestScore) { best = i; bestScore = score; }
    if (known >= 2) return i;
  }
  return best;
}

export function guessMapping(headers: string[], samples: unknown[][]): Mapping[] {
  const used = new Set<Target>();
  const out = headers.map((h, index): Mapping => {
    const t = tidyHeader(h);
    let target: Target = 'custom';
    for (const [tg, re] of SYNONYMS) if (re.test(t) && !used.has(tg)) { target = tg; break; }
    // No useful header? Look at the values.
    if (target === 'custom') {
      const vals = samples.map(r => cellText(r[index])).filter(Boolean);
      if (!used.has('email') && vals.length && vals.filter(v => v.includes('@')).length / vals.length > 0.6) target = 'email';
      else if (!used.has('phone') && vals.length && vals.filter(v => /^[+()\d\s.\-]{7,}$/.test(v)).length / vals.length > 0.6) target = 'phone';
    }
    if (target !== 'custom') used.add(target);
    return { index, header: h || `Column ${index + 1}`, target, ...(target === 'custom' ? { key: fieldKey(h || `column ${index + 1}`) } : {}) };
  });
  // First + last name columns win over a full-name column.
  if (used.has('firstName') && used.has('fullName')) out.forEach(m => { if (m.target === 'fullName') { m.target = 'custom'; m.key = fieldKey(m.header); } });
  for (const m of out) if (m.target === 'custom' && (!m.key || ['email', 'phone', 'firstname', 'lastname', 'owner', 'source'].includes(m.key))) m.key = `${m.key || 'column'}_${m.index + 1}`;
  return out;
}

// ── Cells ────────────────────────────────────────────────────────────────────
const EMPTY = /^(n\/?a|na|none|null|nil|unknown|-+|—|–|\?+|\.|#n\/a|#value!|#ref!|#div\/0!|#name\?|#num!|0{6,})$/i;
export function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  const s = String(v).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  return EMPTY.test(s) ? '' : s;
}

/** JOHN SMITH and mary o'neil become John Smith and Mary O'Neil; Mixed Case is left alone. */
export function tidyName(s: string): string {
  if (!s || (s !== s.toUpperCase() && s !== s.toLowerCase())) return s;
  return s.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (_m, p: string, c: string) => p + c.toUpperCase()).replace(/\bMc(\p{L})/gu, (_m, c: string) => `Mc${c.toUpperCase()}`);
}

export function splitFullName(s: string): { first: string | null; last: string | null } {
  const clean = s.replace(/^(mr|mrs|ms|miss|dr|prof)\.?\s+/i, '').trim();
  if (!clean) return { first: null, last: null };
  if (clean.includes(',')) { const [last, first] = clean.split(',').map(x => x.trim()); return { first: first || null, last: last || null }; }
  const parts = clean.split(' ');
  return { first: parts[0] ?? null, last: parts.slice(1).join(' ') || null };
}

const COMMON_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com', 'live.com', 'msn.com', 'comcast.net', 'att.net', 'sbcglobal.net', 'verizon.net', 'me.com', 'ymail.com', 'protonmail.com', 'bellsouth.net', 'cox.net', 'charter.net'];
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)] as number[]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}
/** gmial.com -> gmail.com. Suggested only; never applied without the person agreeing. */
export function emailSuggestion(email: string): string | undefined {
  const [user, domain] = email.split('@');
  if (!user || !domain || COMMON_DOMAINS.includes(domain)) return undefined;
  const near = COMMON_DOMAINS.find(d => distance(domain, d) <= 2 && Math.abs(domain.length - d.length) <= 2);
  return near ? `${user}@${near}` : undefined;
}

// ── Column-wide types for custom fields (dates and money) ────────────────────
const DATE_RE = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/;
function columnKind(values: string[], header: string): 'date' | 'money' | 'text' {
  const v = values.filter(Boolean);
  if (v.length < 2) return 'text';
  const share = (re: RegExp) => v.filter(x => re.test(x)).length / v.length;
  if (share(DATE_RE) >= 0.8 || share(/^\d{4}-\d{2}-\d{2}$/) >= 0.8) return 'date';
  if (/date|day|when|since|due|birthday/i.test(header) && share(/^\d{5}$/) >= 0.8) return 'date';   // Excel day numbers
  if (share(/^-?\$?\s?-?[\d,]+(\.\d{1,2})?$/) >= 0.8 && v.some(x => /[$,]/.test(x))) return 'money';
  return 'text';
}
function dayFirst(values: string[]): boolean {
  return values.some(x => { const m = DATE_RE.exec(x); return m ? Number(m[1]) > 12 : false; });
}
function toIsoDate(x: string, dmy: boolean): string | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(x)) return x;
  if (/^\d{5}$/.test(x)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(x) * 86_400_000); return d.toISOString().slice(0, 10); }
  const m = DATE_RE.exec(x); if (!m) return null;
  let [a, b, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 100) y += y < 70 ? 2000 : 1900;
  const [mon, day] = dmy ? [b, a] : [a, b];
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return null;
  return `${y}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// ── Rows ─────────────────────────────────────────────────────────────────────
export function cleanRows(rows: unknown[][], headerRow: number, mapping: Mapping[]): CleanRow[] {
  const body = rows.slice(headerRow + 1).map((r, i) => ({ line: headerRow + i + 2, cells: mapping.map(m => cellText(r?.[m.index])) }))
    .filter(r => r.cells.some(Boolean));
  const kinds = mapping.map((m, ci) => (m.target === 'custom' ? columnKind(body.map(r => r.cells[ci]!), m.header) : 'text'));
  const dmy = mapping.map((_m, ci) => kinds[ci] === 'date' && dayFirst(body.map(r => r.cells[ci]!)));

  return body.map(({ line, cells }) => {
    const row: CleanRow = { line, email: null, phone: null, firstName: null, lastName: null, owner: null, fields: {}, changes: [], problems: [] };
    mapping.forEach((m, ci) => {
      const raw = cells[ci]!;
      if (!raw || m.target === 'skip') return;
      switch (m.target) {
        case 'email': {
          const parts = raw.split(/[;,\s/]+/).map(p => p.replace(/^mailto:/i, '')).filter(Boolean);
          const valid = parts.map(normalizeEmail).filter((x): x is string => !!x);
          if (!valid.length) { row.problems.push(`Email doesn’t look right: ${raw}`); break; }
          row.email = valid[0]!;
          if (valid.length > 1) { row.fields.other_email = valid.slice(1).join(', '); row.changes.push(`Kept ${valid.slice(1).join(', ')} as Other email`); }
          if (raw !== row.email && parts.length === 1) row.changes.push(`Email tidied: ${raw} → ${row.email}`);
          row.suggestion = emailSuggestion(row.email);
          break;
        }
        case 'phone': {
          const ext = /(?:ext\.?|x|extension)\s*(\d+)\s*$/i.exec(raw);
          const p = normalizePhone(raw);
          if (!p) { row.problems.push(`Phone doesn’t look right: ${raw}`); break; }
          row.phone = p;
          if (ext) { row.fields.phone_extension = ext[1]!; row.changes.push(`Extension ${ext[1]} kept as Phone extension`); }
          if (raw.replace(/\D/g, '') !== p.replace(/\D/g, '') && !ext && !(p.startsWith('+1') && raw.replace(/\D/g, '').length === 10)) row.changes.push(`Phone tidied: ${raw} → ${p}`);
          break;
        }
        case 'firstName': case 'lastName': { const t = tidyName(raw); row[m.target] = t; if (t !== raw) row.changes.push(`Name tidied: ${raw} → ${t}`); break; }
        case 'fullName': {
          const { first, last } = splitFullName(tidyName(raw));
          row.firstName ??= first; row.lastName ??= last;
          break;
        }
        case 'owner': row.owner = raw.toLowerCase(); break;
        case 'custom': {
          const key = m.key!;
          if (kinds[ci] === 'date') { const d = toIsoDate(raw, dmy[ci]!); row.fields[key] = d ?? raw; if (d && d !== raw) row.changes.push(`${m.header}: ${raw} → ${d}`); }
          else if (kinds[ci] === 'money') { const n = raw.replace(/[$,\s]/g, ''); row.fields[key] = n; }
          else row.fields[key] = raw;
        }
      }
    });
    if (!row.email && !row.phone) row.problems.unshift('No email or phone, so this person can’t be contacted');
    return row;
  });
}

/**
 * The same person more than once in a file: rows linked by any shared email or phone
 * (even through a third row) become one, keeping the first non-empty value of each field.
 */
export function dedupe(rows: CleanRow[]): { rows: CleanRow[]; merged: number } {
  const parent = rows.map((_r, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const owner = new Map<string, number>();
  rows.forEach((r, i) => {
    for (const k of [r.email && `e:${r.email}`, r.phone && `p:${r.phone}`]) {
      if (!k) continue;
      const j = owner.get(k);
      if (j === undefined) owner.set(k, i); else { const a = find(i), b = find(j); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); }
    }
  });
  const out: CleanRow[] = [], byRoot = new Map<number, CleanRow>();
  rows.forEach((r, i) => {
    const root = find(i), keep = byRoot.get(root);
    if (!keep) { byRoot.set(root, r); out.push(r); return; }
    for (const k of ['email', 'phone', 'firstName', 'lastName', 'owner'] as const) keep[k] ??= r[k];
    keep.fields = { ...r.fields, ...keep.fields };
    keep.problems = keep.email || keep.phone ? keep.problems.filter(p => !p.startsWith('No email or phone')) : keep.problems;
    keep.changes.push(`Merged with row ${r.line} (same person)`);
  });
  return { rows: out, merged: rows.length - out.length };
}

/** Pasted Excel cells are tab-separated; CSVs can be commas, semicolons or tabs. */
export const STARTER_CSV = 'First name,Last name,Email,Phone,Owner,Status,Notes\nJordan,Lee,jordan@example.com,(512) 555-0101,you@yourcompany.com,New,Kitchen sink quote\n';

/** Rows per request when importing; the server accepts no more than this at once. */
export const MAX_BATCH = 500;

// lib/import/save.ts — saving an import batch: re-checks every row, adds or updates contacts,
// creates fields for extra columns, and optionally starts everyone on a sequence.
import { and, eq, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../core/db';
import { normalizeEmail, normalizePhone, enrollContact, ContactError } from '../contacts/store';
import { fieldKey } from '../fields/rules';
import { MAX_BATCH } from './normalize';
export { MAX_BATCH };
import { isUniqueViolation } from '../core/errors';

const C = schema.contacts, F = schema.fieldDefinitions, S = schema.senders;


export const importBatch = z.object({
  rows: z.array(z.object({
    line: z.number().int(), email: z.string().max(320).nullable(), phone: z.string().max(40).nullable(),
    firstName: z.string().max(120).nullable(), lastName: z.string().max(120).nullable(), owner: z.string().max(320).nullable(),
    fields: z.record(z.string().max(1000)),
  })).min(1).max(MAX_BATCH),
  columns: z.array(z.object({ key: z.string().max(60), label: z.string().max(120) })).max(60),
  existing: z.enum(['update', 'skip']),
  campaignId: z.string().nullable(),
  consent: z.literal(true, { errorMap: () => ({ message: 'Confirm these people agreed to hear from you.' }) }),
  fileName: z.string().max(200),
});
export type ImportResult = { created: number; updated: number; unchanged: number; skipped: number; enrolled: number; notEnrolled: number; failed: { line: number; reason: string }[] };

export async function saveImport(tenantId: string, who: string, b: z.infer<typeof importBatch>): Promise<ImportResult> {
  const r: ImportResult = { created: 0, updated: 0, unchanged: 0, skipped: 0, enrolled: 0, notEnrolled: 0, failed: [] };
  // Extra columns become contact fields: {{contact.job_type}}, and usable in triggers.
  const cols = b.columns.map(c => ({ key: fieldKey(c.key), label: c.label.trim() || c.key })).filter(c => c.key);
  if (cols.length) await db().insert(F).values(cols.map((c, i) => ({ tenantId, scope: 'contact' as const, key: c.key, label: c.label, position: 100 + i }))).onConflictDoNothing();
  const allowed = new Set([...cols.map(c => c.key), 'other_email', 'phone_extension']);

  const senders = await db().select({ id: S.id, email: S.email, name: S.name }).from(S).where(eq(S.tenantId, tenantId));
  const ownerOf = (v: string | null) => (v ? senders.find(s => s.email.toLowerCase() === v || (s.name ?? '').toLowerCase() === v)?.id ?? null : null);

  const rows = b.rows.map(x => ({ ...x, email: normalizeEmail(x.email), phone: normalizePhone(x.phone),
    fields: Object.fromEntries(Object.entries(x.fields).map(([k, v]) => [fieldKey(k), v.trim()] as [string, string]).filter(([k, v]) => allowed.has(k) && v)) }));
  const emails = rows.map(x => x.email).filter((x): x is string => !!x), phones = rows.map(x => x.phone).filter((x): x is string => !!x);
  const existing = emails.length || phones.length ? await db().select().from(C).where(and(eq(C.tenantId, tenantId),
    or(emails.length ? inArray(C.email, emails) : undefined, phones.length ? inArray(C.phone, phones) : undefined))) : [];
  const note = `Imported by ${who} from ${b.fileName} on ${new Date().toISOString().slice(0, 10)}, consent confirmed`;
  const toEnroll: string[] = [];

  for (const x of rows) {
    if (!x.email && !x.phone) { r.failed.push({ line: x.line, reason: 'No valid email or phone' }); continue; }
    const match = existing.find(c => (x.email && c.email === x.email) || (x.phone && c.phone === x.phone));
    try {
      if (match) {
        if (b.existing === 'skip') { r.skipped++; toEnroll.push(match.id); continue; }
        // Only fill in or change what the sheet has; never blank a value that's already there.
        const set: Record<string, unknown> = {};
        if (x.email && x.email !== match.email) set.email = x.email;
        if (x.phone && x.phone !== match.phone) set.phone = x.phone;
        if (x.firstName && x.firstName !== match.firstName) set.firstName = x.firstName;
        if (x.lastName && x.lastName !== match.lastName) set.lastName = x.lastName;
        const owner = ownerOf(x.owner); if (owner && owner !== match.ownerSenderId) set.ownerSenderId = owner;
        const fields = { ...match.fields, ...x.fields };
        if (JSON.stringify(fields) !== JSON.stringify(match.fields)) set.fields = fields;
        if (Object.keys(set).length) { await db().update(C).set(set).where(eq(C.id, match.id)); r.updated++; } else r.unchanged++;
        toEnroll.push(match.id);
      } else {
        const [row] = await db().insert(C).values({ tenantId, email: x.email, phone: x.phone, firstName: x.firstName, lastName: x.lastName,
          ownerSenderId: ownerOf(x.owner), fields: x.fields, source: 'import', consentNote: note }).returning({ id: C.id });
        existing.push({ id: row!.id, email: x.email, phone: x.phone } as never);
        r.created++; toEnroll.push(row!.id);
      }
    } catch (err) {
      if (isUniqueViolation(err, 'contacts_email_uq') || isUniqueViolation(err, 'contacts_phone_uq')) r.failed.push({ line: x.line, reason: 'Its email or phone already belongs to another contact' });
      else r.failed.push({ line: x.line, reason: 'Couldn’t be saved' });
    }
  }
  if (b.campaignId) for (const id of toEnroll) {
    try { await enrollContact(tenantId, id, b.campaignId); r.enrolled++; }
    catch (err) { if (err instanceof ContactError) r.notEnrolled++; else throw err; }
  }
  return r;
}

/** Google Sheet links only, rewritten to Google's own CSV export. Anything else is refused. */
export function sheetCsvUrl(link: string): string | null {
  let u: URL;
  try { u = new URL(link.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'docs.google.com') return null;
  const m = /^\/spreadsheets\/d\/(e\/)?([\w-]+)/.exec(u.pathname);
  if (!m) return null;
  if (m[1]) return `https://docs.google.com/spreadsheets/d/e/${m[2]}/pub?output=csv${u.searchParams.get('gid') ? `&gid=${u.searchParams.get('gid')}` : ''}`;
  const gid = u.searchParams.get('gid') ?? /gid=(\d+)/.exec(u.hash)?.[1];
  return `https://docs.google.com/spreadsheets/d/${m[2]}/export?format=csv${gid ? `&gid=${gid}` : ''}`;
}

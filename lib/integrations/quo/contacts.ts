// lib/integrations/quo/contacts.ts — Quo as the customer list (one way: Quo → Firstword).
//
// Quo's API lists all contacts (50 a page) but can't filter by "changed since", so each sync
// reads the whole list and compares. Two rules keep sequences safe:
//   • A contact keeps Quo's creation date, so importing old Quo contacts never counts them as
//     "anyone new" for a trigger.
//   • A contact is only rewritten (and its updated time moved) when something in Quo changed,
//     so a sync can never re-trigger sequences on its own.
import { eq, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { normalizeEmail, normalizePhone } from '../../contacts/clean';
import { deleteContact } from '../../contacts/store';
import { fieldKey } from '../../fields/rules';
import { quo } from './api';
import { getQuo } from './connection';

const { contacts: C, connections: CO, senders: S, fieldDefinitions: F } = schema;
type Item = { name: string; value: string | null };
export type QuoContact = { id: string; createdAt: string; updatedAt: string; createdByUserId?: string | null;
  defaultFields: { firstName: string | null; lastName: string | null; company: string | null; role: string | null; emails: Item[]; phoneNumbers: Item[] };
  customFields: { name: string; key?: string; type?: string; value: unknown }[] };
export type SyncState = { enabled: boolean; lastSyncAt?: string; total?: number; created?: number; updated?: number; removed?: number; skipped?: number; complete?: boolean; error?: string };
export const SYNC_EVERY_MS = 30 * 60_000;

function valueText(v: unknown, type?: string): string {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (type === 'date' && typeof v === 'string') return v.slice(0, 10);
  return String(v).trim();
}

/** A Quo contact as a Firstword contact: first usable email and phone, and fields. */
export function mapQuoContact(q: QuoContact) {
  const d = q.defaultFields;
  const email = d.emails.map(e => normalizeEmail(e.value)).find(Boolean) ?? null;
  const phone = d.phoneNumbers.map(p => normalizePhone(p.value)).find(Boolean) ?? null;
  const fields: Record<string, string> = {};
  if (d.company?.trim()) fields.company = d.company.trim();
  if (d.role?.trim()) fields.role = d.role.trim();
  for (const f of q.customFields ?? []) { const k = fieldKey(f.name), v = valueText(f.value, f.type); if (k && v) fields[k] = v; }
  return { email, phone, firstName: d.firstName?.trim() || null, lastName: d.lastName?.trim() || null, fields };
}

const sameFields = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every(k => a[k] === b[k]);
};

async function saveState(connId: string, state: SyncState) {
  await db().update(CO).set({ meta: sql`${CO.meta} || ${JSON.stringify({ contactsSync: state })}::jsonb` }).where(eq(CO.id, connId));
}
export const syncStateOf = (meta: Record<string, unknown> | undefined): SyncState => (meta?.contactsSync as SyncState | undefined) ?? { enabled: false };

export async function syncQuoContacts(tenantId: string, opts: { maxPages?: number; enable?: boolean } = {}): Promise<SyncState | null> {
  const q = await getQuo(tenantId);
  if (!q || q.status !== 'active') return null;
  const prev = syncStateOf(q.meta as unknown as Record<string, unknown>);
  const enabled = opts.enable ?? prev.enabled;
  const key = q.apiKey(), maxPages = opts.maxPages ?? 400;

  // Read every contact in Quo.
  const all: QuoContact[] = [];
  let token: string | null = null, pages = 0, complete = true;
  try {
    do {
      const r: { data: QuoContact[]; nextPageToken: string | null } = await quo(key, `/v1/contacts?maxResults=50${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
      all.push(...r.data); token = r.nextPageToken; pages++;
      if (token && pages >= maxPages) { complete = false; break; }
    } while (token);
  } catch (err) {
    const state = { ...prev, enabled, error: `Couldn’t read contacts from Quo: ${(err as Error).message.slice(0, 160)}`, lastSyncAt: new Date().toISOString() };
    await saveState(q.id, state);
    return state;
  }

  // Quo's custom fields, plus company and role, become contact fields.
  const mapped = all.map(c => ({ q: c, m: mapQuoContact(c) }));
  const labels = new Map<string, string>([['company', 'Company'], ['role', 'Role']]);
  for (const c of all) for (const f of c.customFields ?? []) { const k = fieldKey(f.name); if (k && !labels.has(k)) labels.set(k, f.name); }
  const used = new Set(mapped.flatMap(x => Object.keys(x.m.fields)));
  const defs = [...labels].filter(([k]) => used.has(k));
  if (defs.length) await db().insert(F).values(defs.map(([k, label], i) => ({ tenantId, scope: 'contact' as const, key: k, label, position: 200 + i }))).onConflictDoNothing();

  // Who owns each new contact: the Quo user who created it, if they're on the team.
  const quoUsers = new Map(q.meta.numbers.flatMap(n => n.users).map(u => [u.id, u.email.toLowerCase()]));
  const senders = await db().select({ id: S.id, email: S.email }).from(S).where(eq(S.tenantId, tenantId));
  const ownerOf = (uid?: string | null) => { const e = uid ? quoUsers.get(uid) : undefined; return e ? senders.find(s => s.email.toLowerCase() === e)?.id ?? null : null; };

  const existing = await db().select().from(C).where(eq(C.tenantId, tenantId));
  const byRef = new Map(existing.filter(c => c.source === 'quo' && c.sourceRef).map(c => [c.sourceRef!, c]));
  const byEmail = new Map(existing.filter(c => c.email).map(c => [c.email!, c]));
  const byPhone = new Map(existing.filter(c => c.phone).map(c => [c.phone!, c]));
  const st = { created: 0, updated: 0, removed: 0, skipped: 0 };
  const seen = new Set<string>();

  for (const { q: qc, m } of mapped) {
    seen.add(qc.id);
    if (!m.email && !m.phone) { st.skipped++; continue; }
    const row = byRef.get(qc.id) ?? (m.email ? byEmail.get(m.email) : undefined) ?? (m.phone ? byPhone.get(m.phone) : undefined);
    try {
      if (row) {
        if (row.source === 'quo' && row.sourceRef && row.sourceRef !== qc.id) { st.skipped++; continue; }   // another Quo contact already has this email or phone
        const fields = { ...row.fields, ...m.fields };
        const changed = row.email !== m.email || row.phone !== m.phone || row.firstName !== m.firstName || row.lastName !== m.lastName || !sameFields(row.fields, fields);
        if (changed) {
          await db().update(C).set({ email: m.email, phone: m.phone, firstName: m.firstName, lastName: m.lastName, fields, source: 'quo', sourceRef: qc.id, updatedAt: new Date() }).where(eq(C.id, row.id));
          st.updated++;
        } else if (row.sourceRef !== qc.id) {
          await db().update(C).set({ source: 'quo', sourceRef: qc.id, updatedAt: row.updatedAt }).where(eq(C.id, row.id));   // linked, nothing changed
        }
      } else {
        const ins = await db().insert(C).values({ tenantId, email: m.email, phone: m.phone, firstName: m.firstName, lastName: m.lastName, fields: m.fields,
          ownerSenderId: ownerOf(qc.createdByUserId), source: 'quo', sourceRef: qc.id, consentNote: 'Synced from Quo',
          createdAt: new Date(qc.createdAt), updatedAt: new Date() }).onConflictDoNothing().returning({ id: C.id });
        if (ins.length) st.created++; else st.skipped++;
      }
    } catch { st.skipped++; }
  }

  // Contacts deleted in Quo leave Firstword too, but only after a complete read.
  if (complete) {
    const gone = existing.filter(c => c.source === 'quo' && c.sourceRef && !seen.has(c.sourceRef));
    for (const c of gone) if (await deleteContact(tenantId, c.id)) st.removed++;
  }
  const state: SyncState = { enabled, lastSyncAt: new Date().toISOString(), total: all.length, complete, ...st };
  await saveState(q.id, state);
  return state;
}

/** Called from each workspace run: sync if it's switched on and due. */
export async function syncQuoContactsIfDue(tenantId: string, now = Date.now()): Promise<SyncState | null> {
  const q = await getQuo(tenantId);
  if (!q || q.status !== 'active') return null;
  const s = syncStateOf(q.meta as unknown as Record<string, unknown>);
  if (!s.enabled || (s.lastSyncAt && now - Date.parse(s.lastSyncAt) < SYNC_EVERY_MS)) return null;
  return syncQuoContacts(tenantId);
}

export async function setQuoSync(tenantId: string, enabled: boolean) {
  const q = await getQuo(tenantId);
  if (!q) return false;
  await saveState(q.id, { ...syncStateOf(q.meta as unknown as Record<string, unknown>), enabled });
  return true;
}

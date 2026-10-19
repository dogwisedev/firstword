// lib/integrations/quo/contacts.ts — Quo as the customer list (one way: Quo → Firstword).
//
// Quo's API lists all contacts (50 a page) but can't filter by "changed since", so each sync
// reads the whole list and compares. A big list takes several rounds: each round works for a
// time budget, saves its place, and the next round (the page, or the 5-minute scheduler)
// carries on. Contacts deleted in Quo are removed only after a complete pass. Rules that keep
// sequences safe:
//   • A contact keeps Quo's creation date, so importing old Quo contacts never counts them as
//     "anyone new" for a trigger.
//   • A contact is only rewritten (and its updated time moved) when something in Quo changed,
//     so a sync can never re-trigger sequences on its own.
import { and, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db, schema } from '../../core/db';
import { normalizeEmail, normalizePhone } from '../../contacts/clean';
import { recordEvents } from '../../engine/events';
import { acquireLock } from '../../core/redis';
import { tenantKey } from '../../core/keys';
import { fieldKey } from '../../fields/rules';
import { quo } from './api';
import { getQuo } from './connection';

const { contacts: C, connections: CO, senders: S, fieldDefinitions: F, enrollments: E } = schema;
type Item = { name: string; value: string | null };
export type QuoContact = { id: string; createdAt: string; updatedAt: string; createdByUserId?: string | null;
  defaultFields: { firstName: string | null; lastName: string | null; company: string | null; role: string | null; emails: Item[]; phoneNumbers: Item[] };
  customFields: { name: string; key?: string; type?: string; value: unknown }[] };
/** A pass in progress: where it got to in Quo's list, so the next round carries on. */
export type SyncRun = { pageToken: string | null; startedAt: string; seen: number; created: number; updated: number; skipped: number };
export type SyncState = { enabled: boolean; lastSyncAt?: string; total?: number; created?: number; updated?: number; removed?: number; skipped?: number; complete?: boolean; error?: string; run?: SyncRun };
export type SyncResult = SyncState & { done: boolean; busy?: boolean };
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
const keep = { updatedAt: sql`${C.updatedAt}` };   // writes that aren't changes from Quo keep the updated time

async function saveState(connId: string, state: SyncState) {
  await db().update(CO).set({ meta: sql`(${CO.meta} - 'contactsSync') || ${JSON.stringify({ contactsSync: state })}::jsonb` }).where(eq(CO.id, connId));
}
export const syncStateOf = (meta: Record<string, unknown> | undefined): SyncState => (meta?.contactsSync as SyncState | undefined) ?? { enabled: false };

/** One page of Quo contacts into Firstword: a few queries per page, not one per contact. */
async function savePage(tenantId: string, page: QuoContact[], run: SyncRun, ownerOf: (uid?: string | null) => string | null) {
  const stamp = new Date(run.startedAt);
  const mapped = page.map(c => ({ q: c, m: mapQuoContact(c) }));

  const labels = new Map<string, string>([['company', 'Company'], ['role', 'Role']]);
  for (const c of page) for (const f of c.customFields ?? []) { const k = fieldKey(f.name); if (k && !labels.has(k)) labels.set(k, f.name); }
  const used = new Set(mapped.flatMap(x => Object.keys(x.m.fields)));
  const defs = [...labels].filter(([k]) => used.has(k));
  if (defs.length) await db().insert(F).values(defs.map(([k, label], i) => ({ tenantId, scope: 'contact' as const, key: k, label, position: 200 + i }))).onConflictDoNothing();

  const refs = page.map(c => c.id), emails = mapped.map(x => x.m.email).filter((x): x is string => !!x), phones = mapped.map(x => x.m.phone).filter((x): x is string => !!x);
  const existing = await db().select().from(C).where(and(eq(C.tenantId, tenantId), or(
    and(eq(C.source, 'quo'), inArray(C.sourceRef, refs)), emails.length ? inArray(C.email, emails) : undefined, phones.length ? inArray(C.phone, phones) : undefined)));
  const byRef = new Map(existing.filter(c => c.source === 'quo' && c.sourceRef).map(c => [c.sourceRef!, c]));
  const byEmail = new Map(existing.filter(c => c.email).map(c => [c.email!, c]));
  const byPhone = new Map(existing.filter(c => c.phone).map(c => [c.phone!, c]));
  const claimed = new Set<string>();   // emails and phones taken earlier in this page
  const inserts: (typeof C.$inferInsert)[] = [];

  for (const { q: qc, m } of mapped) {
    if (!m.email && !m.phone) { run.skipped++; continue; }
    const row = byRef.get(qc.id) ?? (m.email ? byEmail.get(m.email) : undefined) ?? (m.phone ? byPhone.get(m.phone) : undefined);
    try {
      if (row) {
        if (row.source === 'quo' && row.sourceRef && row.sourceRef !== qc.id) { run.skipped++; continue; }   // another Quo contact has this email or phone
        const fields = { ...row.fields, ...m.fields };
        const changed = row.email !== m.email || row.phone !== m.phone || row.firstName !== m.firstName || row.lastName !== m.lastName || !sameFields(row.fields, fields);
        if (changed) {
          await db().update(C).set({ email: m.email, phone: m.phone, firstName: m.firstName, lastName: m.lastName, fields, source: 'quo', sourceRef: qc.id, syncedAt: stamp, updatedAt: new Date() }).where(eq(C.id, row.id));
          run.updated++;
        } else if (row.source !== 'quo' || row.sourceRef !== qc.id) {
          await db().update(C).set({ source: 'quo', sourceRef: qc.id, syncedAt: stamp, ...keep }).where(eq(C.id, row.id));   // linked, nothing changed
        }
      } else {
        if ((m.email && claimed.has(m.email)) || (m.phone && claimed.has(m.phone))) { run.skipped++; continue; }
        if (m.email) claimed.add(m.email); if (m.phone) claimed.add(m.phone);
        inserts.push({ tenantId, email: m.email, phone: m.phone, firstName: m.firstName, lastName: m.lastName, fields: m.fields,
          ownerSenderId: ownerOf(qc.createdByUserId), source: 'quo', sourceRef: qc.id, consentNote: 'Synced from Quo', syncedAt: stamp,
          createdAt: new Date(qc.createdAt), updatedAt: new Date() });
      }
    } catch { run.skipped++; }
  }
  if (inserts.length) {
    const ins = await db().insert(C).values(inserts).onConflictDoNothing().returning({ id: C.id });
    run.created += ins.length; run.skipped += inserts.length - ins.length;
  }
  // Everyone on this page was seen in Quo during this pass (without moving their updated time).
  await db().update(C).set({ syncedAt: stamp, ...keep }).where(and(eq(C.tenantId, tenantId), eq(C.source, 'quo'), inArray(C.sourceRef, refs)));
  run.seen += page.length;
}

/** Removes Quo contacts (all, or ones a complete pass didn't see), stopping their sequences. */
export async function removeQuoContacts(tenantId: string, notSeenSince?: Date): Promise<number> {
  let removed = 0;
  for (;;) {
    const ids = (await db().select({ id: C.id }).from(C).where(and(eq(C.tenantId, tenantId), eq(C.source, 'quo'),
      notSeenSince ? or(isNull(C.syncedAt), lt(C.syncedAt, notSeenSince)) : undefined)).limit(500)).map(r => r.id);
    if (!ids.length) return removed;
    const stopped = await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Contact was removed from Quo', nextSendAt: null })
      .where(and(eq(E.tenantId, tenantId), eq(E.status, 'active'), inArray(E.contactId, ids))).returning({ id: E.id, c: E.campaignId, k: E.contactId });
    await recordEvents(tenantId, stopped.map(s => ({ type: 'stopped' as const, campaignId: s.c, enrollmentId: s.id, contactId: s.k, detail: 'Contact was removed from Quo' })));
    removed += (await db().delete(C).where(and(eq(C.tenantId, tenantId), inArray(C.id, ids))).returning({ id: C.id })).length;
  }
}

/**
 * One round of syncing: carries on the pass in progress (or starts one), for up to budgetMs.
 * Returns done: true when a full pass finished.
 */
export async function syncQuoContacts(tenantId: string, opts: { budgetMs?: number; enable?: boolean; restart?: boolean } = {}): Promise<SyncResult | null> {
  const q = await getQuo(tenantId);
  if (!q || q.status !== 'active') return null;
  const release = await acquireLock(tenantKey(tenantId, 'quo-contacts'), 120);
  const prev = syncStateOf(q.meta as unknown as Record<string, unknown>);
  if (!release) return { ...prev, done: false, busy: true };
  try {
    const enabled = opts.enable ?? prev.enabled;
    const run: SyncRun = prev.run && !opts.restart ? { ...prev.run } : { pageToken: null, startedAt: new Date().toISOString(), seen: 0, created: 0, updated: 0, skipped: 0 };
    const deadline = Date.now() + (opts.budgetMs ?? 40_000);
    const quoUsers = new Map(q.meta.numbers.flatMap(n => n.users).map(u => [u.id, u.email.toLowerCase()]));
    const senders = await db().select({ id: S.id, email: S.email }).from(S).where(eq(S.tenantId, tenantId));
    const ownerOf = (uid?: string | null) => { const e = uid ? quoUsers.get(uid) : undefined; return e ? senders.find(s => s.email.toLowerCase() === e)?.id ?? null : null; };
    const key = q.apiKey();
    for (;;) {
      let page: { data: QuoContact[]; nextPageToken: string | null };
      try { page = await quo(key, `/v1/contacts?maxResults=50${run.pageToken ? `&pageToken=${encodeURIComponent(run.pageToken)}` : ''}`); }
      catch (err) {
        const state: SyncState = { ...prev, enabled, run, error: `Couldn’t read contacts from Quo: ${(err as Error).message.slice(0, 160)}` };
        await saveState(q.id, state);
        return { ...state, done: false };
      }
      await savePage(tenantId, page.data, run, ownerOf);
      run.pageToken = page.nextPageToken;
      if (!run.pageToken) {
        // A complete pass: anyone it didn't see was deleted in Quo.
        const removed = await removeQuoContacts(tenantId, new Date(run.startedAt));
        const state: SyncState = { enabled, lastSyncAt: new Date().toISOString(), total: run.seen, created: run.created, updated: run.updated, skipped: run.skipped, removed, complete: true };
        await saveState(q.id, state);
        return { ...state, done: true };
      }
      if (Date.now() > deadline) {
        const state: SyncState = { ...prev, enabled, run, error: undefined };
        await saveState(q.id, state);
        return { ...state, done: false };
      }
    }
  } finally { await release(); }
}

/** Called from each workspace run: carries on a pass in progress, or starts one when due. */
export async function syncQuoContactsIfDue(tenantId: string, now = Date.now()): Promise<SyncResult | null> {
  const q = await getQuo(tenantId);
  if (!q || q.status !== 'active') return null;
  const s = syncStateOf(q.meta as unknown as Record<string, unknown>);
  if (!s.enabled) return null;
  if (!s.run && s.lastSyncAt && now - Date.parse(s.lastSyncAt) < SYNC_EVERY_MS) return null;
  return syncQuoContacts(tenantId, { budgetMs: 20_000 });
}

export async function setQuoSync(tenantId: string, enabled: boolean) {
  const q = await getQuo(tenantId);
  if (!q) return false;
  const { run: _run, ...rest } = syncStateOf(q.meta as unknown as Record<string, unknown>);
  await saveState(q.id, { ...rest, enabled });
  return true;
}

// lib/contacts/store.ts — Firstword-mode contacts: list, add, edit, delete, add to a sequence.
import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '../core/db';
import { isUniqueViolation } from '../core/errors';
import { recordEvent } from '../engine/events';
import { isValidTimezone } from '../core/time';

const C = schema.contacts, E = schema.enrollments, CA = schema.campaigns, ST = schema.campaignSteps;
export class ContactError extends Error {}

/** Phones become +1XXXXXXXXXX (US/Canada default) when they clearly are; otherwise kept as typed. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.replace(/(ext\.?|x)\s*\d+$/i, '').trim();
  const digits = s.replace(/\D/g, '');
  if (!digits) return null;
  if (s.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return digits.length >= 7 ? `+${digits}` : null;
}
export const normalizeEmail = (raw: string | null | undefined) => {
  const e = raw?.trim().replace(/^mailto:/i, '').toLowerCase();
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};

export const contactInput = z.object({
  email: z.string().max(320).nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  firstName: z.string().trim().max(120).nullable().optional(),
  lastName: z.string().trim().max(120).nullable().optional(),
  ownerSenderId: z.string().nullable().optional(),
  timezone: z.string().nullable().optional().refine(v => !v || isValidTimezone(v), 'Choose a valid timezone.'),
  fields: z.record(z.string().max(1000)).optional(),
  consent: z.boolean().optional(),
});
export type ContactInput = z.infer<typeof contactInput>;

function clean(i: ContactInput) {
  const email = i.email === undefined ? undefined : normalizeEmail(i.email);
  if (i.email && !email) throw new ContactError('That email address doesn’t look right.');
  const phone = i.phone === undefined ? undefined : normalizePhone(i.phone);
  if (i.phone && !phone) throw new ContactError('That phone number doesn’t look right.');
  return { email, phone, firstName: i.firstName || null, lastName: i.lastName || null, ownerSenderId: i.ownerSenderId ?? null, timezone: i.timezone || null, fields: i.fields ?? {} };
}

export async function listContacts(tenantId: string, q?: string, page = 0) {
  const term = q?.trim();
  const where = and(eq(C.tenantId, tenantId), term ? or(ilike(C.email, `%${term}%`), ilike(C.firstName, `%${term}%`), ilike(C.lastName, `%${term}%`), ilike(C.phone, `%${term.replace(/\D/g, '') || term}%`)) : undefined);
  const [rows, total] = await Promise.all([
    db().select().from(C).where(where).orderBy(desc(C.createdAt), asc(C.id)).limit(50).offset(page * 50),
    db().select({ n: sql<number>`count(*)`.mapWith(Number) }).from(C).where(where),
  ]);
  return { rows, total: total[0]?.n ?? 0 };
}

export async function createContact(tenantId: string, i: ContactInput, who: string) {
  const v = clean(i);
  if (!v.email && !v.phone) throw new ContactError('Add an email address or a phone number.');
  if (!i.consent) throw new ContactError('Confirm this person agreed to hear from you.');
  try {
    const [row] = await db().insert(C).values({ tenantId, ...v, email: v.email ?? null, phone: v.phone ?? null, source: 'manual', consentNote: `Added by ${who} with consent confirmed` }).returning();
    return row!;
  } catch (err) {
    if (isUniqueViolation(err, 'contacts_email_uq')) throw new ContactError('A contact with that email already exists.');
    if (isUniqueViolation(err, 'contacts_phone_uq')) throw new ContactError('A contact with that phone number already exists.');
    throw err;
  }
}

export async function updateContact(tenantId: string, id: string, i: ContactInput) {
  const v = clean(i);
  const set = Object.fromEntries(Object.entries(v).filter(([k]) => (i as Record<string, unknown>)[k === 'fields' ? 'fields' : k] !== undefined));
  try {
    const r = await db().update(C).set(set).where(and(eq(C.tenantId, tenantId), eq(C.id, id))).returning();
    return r[0] ?? null;
  } catch (err) {
    if (isUniqueViolation(err, 'contacts_email_uq') || isUniqueViolation(err, 'contacts_phone_uq')) throw new ContactError('Another contact already has that email or phone.');
    throw err;
  }
}

/** Deleting stops the contact's sequences; their sent-message history stays for reports. */
export async function deleteContact(tenantId: string, id: string): Promise<boolean> {
  const stopped = await db().update(E).set({ status: 'stopped', endedAt: new Date(), endReason: 'Contact was deleted', nextSendAt: null })
    .where(and(eq(E.tenantId, tenantId), eq(E.contactId, id), eq(E.status, 'active'))).returning({ id: E.id, c: E.campaignId });
  for (const s of stopped) await recordEvent(tenantId, { type: 'stopped', campaignId: s.c, enrollmentId: s.id, contactId: id, detail: 'Contact was deleted' });
  return (await db().delete(C).where(and(eq(C.tenantId, tenantId), eq(C.id, id))).returning({ id: C.id })).length > 0;
}

/** "Add to sequence": the same rules as triggers (one active sequence at a time, once per sequence). */
export async function enrollContact(tenantId: string, contactId: string, campaignId: string): Promise<string> {
  const c = (await db().select().from(CA).where(and(eq(CA.tenantId, tenantId), eq(CA.id, campaignId))).limit(1))[0];
  if (!c) throw new ContactError('That sequence no longer exists.');
  if (c.status !== 'active') throw new ContactError('Turn the sequence on first.');
  const first = (await db().select({ d: ST.delayMinutes }).from(ST).where(eq(ST.campaignId, campaignId)).orderBy(ST.position).limit(1))[0];
  if (!first) throw new ContactError('That sequence has no steps.');
  const now = new Date();
  try {
    const [e] = await db().insert(E).values({ tenantId, campaignId, contactId, nextSendAt: new Date(now.getTime() + first.d * 60000), enrolledAt: now }).returning({ id: E.id });
    await recordEvent(tenantId, { type: 'enrolled', campaignId, enrollmentId: e!.id, contactId, detail: 'Added by hand' });
    return e!.id;
  } catch (err) {
    if (isUniqueViolation(err, 'enrollments_one_active_uq')) throw new ContactError('They’re already in another sequence. Stop that one first.');
    if (isUniqueViolation(err, 'enrollments_campaign_contact_uq')) throw new ContactError('They’ve already been through this sequence.');
    throw err;
  }
}

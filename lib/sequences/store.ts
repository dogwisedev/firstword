// lib/sequences/store.ts — reading and saving sequences, steps, triggers and folders.
// Every function takes the tenant id and filters on it: no query here can reach
// another workspace's rows.
import { and, asc, count, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { recordEvents } from '../engine/events';
import { db, schema } from '../core/db';
import type { SequenceInput } from './rules';

const { campaigns, campaignSteps: steps, triggers, folders, enrollments } = schema;
export type Sequence = Awaited<ReturnType<typeof getSequence>>;

export class VersionConflictError extends Error { constructor() { super('version_conflict'); } }

export async function listSequences(tenantId: string) {
  const [rows, folderRows, stepCounts, activeCounts] = await Promise.all([
    db().select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, folderId: campaigns.folderId, updatedAt: campaigns.updatedAt })
      .from(campaigns).where(eq(campaigns.tenantId, tenantId)).orderBy(asc(campaigns.name)),
    db().select().from(folders).where(eq(folders.tenantId, tenantId)).orderBy(asc(folders.position), asc(folders.name)),
    db().select({ id: steps.campaignId, n: count() }).from(steps).where(eq(steps.tenantId, tenantId)).groupBy(steps.campaignId),
    db().select({ id: enrollments.campaignId, n: count() }).from(enrollments)
      .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.status, 'active'))).groupBy(enrollments.campaignId),
  ]);
  const sc = new Map(stepCounts.map(r => [r.id, r.n]));
  const ac = new Map(activeCounts.map(r => [r.id, r.n]));
  return {
    folders: folderRows,
    sequences: rows.map(r => ({ ...r, steps: sc.get(r.id) ?? 0, activeContacts: ac.get(r.id) ?? 0 })),
  };
}

export async function getSequence(tenantId: string, id: string) {
  const c = (await db().select().from(campaigns).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, id))).limit(1))[0];
  if (!c) return null;
  const [stepRows, triggerRows] = await Promise.all([
    db().select().from(steps).where(and(eq(steps.tenantId, tenantId), eq(steps.campaignId, id))).orderBy(asc(steps.position)),
    db().select().from(triggers).where(and(eq(triggers.tenantId, tenantId), eq(triggers.campaignId, id))).orderBy(asc(triggers.createdAt)),
  ]);
  return { ...c, steps: stepRows, triggers: triggerRows };
}

export async function createSequence(tenantId: string, input: { name: string; folderId?: string | null }): Promise<string> {
  const id = crypto.randomUUID();
  await db().batch([
    db().insert(campaigns).values({ id, tenantId, name: input.name, folderId: input.folderId ?? null }),
    // Start with one empty email so the editor isn't blank.
    db().insert(steps).values({ tenantId, campaignId: id, position: 1, channel: 'email', delayMinutes: 0, subject: '', body: '' }),
  ]);
  return id;
}

/**
 * Saves the whole sequence. The version check runs first, on its own: it either claims
 * the next version or fails, so two people saving at once can't overwrite each other.
 */
export async function saveSequence(tenantId: string, id: string, s: SequenceInput): Promise<number> {
  const claimed = await db().update(campaigns).set({
    name: s.name, status: s.status, folderId: s.folderId, senderRule: s.senderRule,
    fixedSenderId: s.senderRule === 'fixed' ? s.fixedSenderId : null,
    sendStartMins: s.sendStartMins, sendEndMins: s.sendEndMins, sendDays: s.sendDays,
    maxEnrollPerDay: s.maxEnrollPerDay, maxSendsPerDay: s.maxSendsPerDay, stopOnReply: s.stopOnReply,
    version: sql`${campaigns.version} + 1`,
  }).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, id), eq(campaigns.version, s.version)))
    .returning({ version: campaigns.version });
  if (!claimed[0]) throw new VersionConflictError();

  const existingTriggers = await db().select().from(triggers).where(and(eq(triggers.tenantId, tenantId), eq(triggers.campaignId, id)));
  const prevTrigger = new Map(existingTriggers.map(t => [t.id, t]));

  const stepIds = s.steps.map(st => st.id ?? crypto.randomUUID());
  const triggerIds = s.triggers.map(t => (t.id && prevTrigger.has(t.id) ? t.id : crypto.randomUUID()));
  const now = new Date();
  const ops = [
    db().delete(steps).where(and(eq(steps.tenantId, tenantId), eq(steps.campaignId, id),
      stepIds.length ? notInArray(steps.id, stepIds) : sql`true`)),
    // Park positions out of the way first so reordering can't collide on (campaign, position).
    db().update(steps).set({ position: sql`-1000 - ${steps.position}` }).where(and(eq(steps.tenantId, tenantId), eq(steps.campaignId, id))),
    ...s.steps.map((st, i) => {
      const design = st.channel === 'email' && st.format === 'design';
      const v = { channel: st.channel, delayMinutes: st.delayMinutes, subject: st.channel === 'email' ? st.subject ?? '' : null, body: design ? '' : st.body,
        format: design ? 'design' as const : 'plain' as const, designId: design ? st.designId : null, position: i + 1,
        variants: (st.variants ?? []).map(x => ({ key: x.key, subject: st.channel === 'email' ? x.subject ?? '' : null, body: design ? '' : x.body, designId: design ? x.designId : null })) };
      return db().insert(steps).values({ id: stepIds[i]!, tenantId, campaignId: id, ...v })
        .onConflictDoUpdate({ target: steps.id, set: v, where: and(eq(steps.tenantId, tenantId), eq(steps.campaignId, id)) });
    }),
    db().delete(triggers).where(and(eq(triggers.tenantId, tenantId), eq(triggers.campaignId, id),
      triggerIds.length ? notInArray(triggers.id, triggerIds) : sql`true`)),
    ...s.triggers.map((t, i) => {
      const prev = prevTrigger.get(triggerIds[i]!);
      const changed = !prev || prev.object !== t.object || JSON.stringify(prev.conditions) !== JSON.stringify(t.conditions) || prev.mode !== t.mode;
      // New or changed triggers start fresh: "new only" looks at changes from now; "include existing" from the beginning.
      const lastCheckedAt = changed ? (t.mode === 'new_only' ? now : null) : prev!.lastCheckedAt;
      const v = { kind: t.kind, object: t.object, conditions: t.conditions, mode: t.mode, allowReenroll: t.allowReenroll, dealContacts: t.dealContacts, active: t.active, lastCheckedAt };
      return db().insert(triggers).values({ id: triggerIds[i]!, tenantId, campaignId: id, ...v })
        .onConflictDoUpdate({ target: triggers.id, set: v, where: and(eq(triggers.tenantId, tenantId), eq(triggers.campaignId, id)) });
    }),
  ];
  await db().batch(ops as unknown as Parameters<ReturnType<typeof db>['batch']>[0]);
  return claimed[0].version;
}

/**
 * Deleting stops the sequence for everyone in it, so they're free to join other sequences.
 * A sequence that has sent something is archived to keep its history; one that never
 * sent anything is removed completely.
 */
export async function deleteSequence(tenantId: string, id: string): Promise<{ result: 'deleted' | 'archived'; stopped: number } | 'not_found'> {
  const c = await db().select({ id: campaigns.id }).from(campaigns).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, id))).limit(1);
  if (!c[0]) return 'not_found';
  const sent = await db().select({ n: count() }).from(schema.messages).where(and(eq(schema.messages.tenantId, tenantId), eq(schema.messages.campaignId, id)));
  if ((sent[0]?.n ?? 0) === 0) {
    const inIt = await db().select({ n: count() }).from(enrollments)
      .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.campaignId, id), inArray(enrollments.status, ['active', 'paused'])));
    await db().delete(campaigns).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, id)));   // its enrollments go with it
    return { result: 'deleted', stopped: inIt[0]?.n ?? 0 };
  }
  const stopped = await db().update(enrollments).set({ status: 'stopped', endedAt: new Date(), endReason: 'Sequence deleted', nextSendAt: null })
    .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.campaignId, id), inArray(enrollments.status, ['active', 'paused'])))
    .returning({ id: enrollments.id, contactId: enrollments.contactId });
  await recordEvents(tenantId, stopped.map(s => ({ type: 'stopped' as const, campaignId: id, enrollmentId: s.id, contactId: s.contactId, detail: 'Sequence deleted' })));
  await db().update(campaigns).set({ status: 'archived', version: sql`${campaigns.version} + 1` }).where(and(eq(campaigns.tenantId, tenantId), eq(campaigns.id, id)));
  return { result: 'archived', stopped: stopped.length };
}

export async function createFolder(tenantId: string, name: string): Promise<string> {
  const id = crypto.randomUUID();
  await db().insert(folders).values({ id, tenantId, name });
  return id;
}
export async function renameFolder(tenantId: string, id: string, name: string): Promise<boolean> {
  return (await db().update(folders).set({ name }).where(and(eq(folders.tenantId, tenantId), eq(folders.id, id))).returning({ id: folders.id })).length > 0;
}
/** Sequences in the folder move to "No folder" (the foreign key sets them to null). */
export async function deleteFolder(tenantId: string, id: string): Promise<boolean> {
  return (await db().delete(folders).where(and(eq(folders.tenantId, tenantId), eq(folders.id, id))).returning({ id: folders.id })).length > 0;
}

export async function folderBelongs(tenantId: string, folderId: string | null): Promise<boolean> {
  if (!folderId) return true;
  return (await db().select({ id: folders.id }).from(folders).where(and(eq(folders.tenantId, tenantId), eq(folders.id, folderId))).limit(1)).length > 0;
}
export async function senderBelongs(tenantId: string, senderId: string | null): Promise<boolean> {
  if (!senderId) return true;
  return (await db().select({ id: schema.senders.id }).from(schema.senders).where(and(eq(schema.senders.tenantId, tenantId), eq(schema.senders.id, senderId))).limit(1)).length > 0;
}
export async function listSenders(tenantId: string) {
  return db().select({ id: schema.senders.id, name: schema.senders.name, email: schema.senders.email, active: schema.senders.active, bookingLink: schema.senders.bookingLink, fields: schema.senders.fields })
    .from(schema.senders).where(eq(schema.senders.tenantId, tenantId)).orderBy(asc(schema.senders.name));
}

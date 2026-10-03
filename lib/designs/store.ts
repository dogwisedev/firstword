// lib/designs/store.ts — marketing email designs for a workspace.
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { checkEmail } from './spamcheck';
import { htmlToText, sanitizeEmailHtml, starterHtml } from './html';

const { designs, campaignSteps: steps, campaigns } = schema;
export const MAX_HTML_BYTES = 500_000;
export const MAX_PROJECT_BYTES = 2_000_000;

export class DesignConflictError extends Error { constructor() { super('version_conflict'); } }
export class DesignInUseError extends Error { constructor(public sequences: string[]) { super('in_use'); } }

export async function listDesigns(tenantId: string) {
  const [rows, usage] = await Promise.all([
    db().select({ id: designs.id, name: designs.name, score: designs.score, source: designs.source, updatedAt: designs.updatedAt, html: designs.html })
      .from(designs).where(eq(designs.tenantId, tenantId)).orderBy(desc(designs.updatedAt)),
    db().select({ id: steps.designId, n: count() }).from(steps)
      .where(and(eq(steps.tenantId, tenantId), eq(steps.format, 'design'))).groupBy(steps.designId),
  ]);
  const used = new Map(usage.map(u => [u.id, u.n]));
  return rows.map(r => ({ ...r, usedIn: used.get(r.id) ?? 0 }));
}

export async function getDesign(tenantId: string, id: string) {
  return (await db().select().from(designs).where(and(eq(designs.tenantId, tenantId), eq(designs.id, id))).limit(1))[0] ?? null;
}

export async function designsBelong(tenantId: string, ids: string[]): Promise<boolean> {
  const unique = [...new Set(ids)];
  if (!unique.length) return true;
  const found = await db().select({ id: designs.id }).from(designs).where(and(eq(designs.tenantId, tenantId), inArray(designs.id, unique)));
  return found.length === unique.length;
}

/** Cleans the HTML and works out the plain-text version and spam score. */
function derive(html: string) {
  const clean = sanitizeEmailHtml(html);
  return { html: clean, text: htmlToText(clean), score: checkEmail({ subject: 'Subject', html: clean }).score };
}

export async function createDesign(tenantId: string, input: { name: string; html?: string; brand?: string }): Promise<string> {
  const id = crypto.randomUUID();
  const imported = input.html !== undefined;
  await db().insert(designs).values({ id, tenantId, name: input.name, source: imported ? 'html' : 'builder', ...derive(input.html ?? starterHtml(input.brand ?? 'Your business')) });
  return id;
}

export async function saveDesign(tenantId: string, id: string, input: { version: number; name: string; html: string; project: Record<string, unknown> | null }): Promise<number> {
  const r = await db().update(designs).set({
    name: input.name, project: input.project, source: input.project ? 'builder' : 'html', ...derive(input.html),
    version: sql`${designs.version} + 1`,
  }).where(and(eq(designs.tenantId, tenantId), eq(designs.id, id), eq(designs.version, input.version))).returning({ version: designs.version });
  if (!r[0]) throw new DesignConflictError();
  return r[0].version;
}

export async function duplicateDesign(tenantId: string, id: string): Promise<string | null> {
  const d = await getDesign(tenantId, id);
  if (!d) return null;
  const copy = crypto.randomUUID();
  await db().insert(designs).values({ id: copy, tenantId, name: `${d.name} (copy)`, project: d.project, html: d.html, text: d.text, source: d.source, score: d.score });
  return copy;
}

/** Refuses while a sequence step uses the design, naming those sequences. */
export async function deleteDesign(tenantId: string, id: string): Promise<boolean> {
  const users = await db().selectDistinct({ name: campaigns.name }).from(steps).innerJoin(campaigns, eq(campaigns.id, steps.campaignId))
    .where(and(eq(steps.tenantId, tenantId), eq(steps.designId, id)));
  if (users.length) throw new DesignInUseError(users.map(u => u.name));
  return (await db().delete(designs).where(and(eq(designs.tenantId, tenantId), eq(designs.id, id))).returning({ id: designs.id })).length > 0;
}

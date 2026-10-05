// lib/designs/live.ts — whether a design is in a sequence that's on or paused.
import { and, eq, inArray } from 'drizzle-orm';
import { db, schema } from '../core/db';

export async function designIsLive(tenantId: string, designId: string): Promise<boolean> {
  const { campaignSteps: S, campaigns: C } = schema;
  const rows = await db().select({ variants: S.variants, designId: S.designId }).from(S).innerJoin(C, eq(C.id, S.campaignId))
    .where(and(eq(S.tenantId, tenantId), eq(S.format, 'design'), inArray(C.status, ['active', 'paused'])));
  return rows.some(r => r.designId === designId || (r.variants ?? []).some(v => v.designId === designId));
}

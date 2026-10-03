// lib/core/audit.ts — a record of who changed what in a workspace.
import { db, schema } from './db';

export async function audit(tenantId: string, actor: string, action: string, target?: string, meta: Record<string, unknown> = {}) {
  try {
    await db().insert(schema.auditLog).values({ tenantId, actor, action, target, meta });
  } catch (err) {
    console.error('[audit] failed to record', action, err);   // never block the action itself
  }
}

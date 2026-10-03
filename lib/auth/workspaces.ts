// lib/auth/workspaces.ts — the link between Better Auth workspaces and tenants.
import { asc, eq } from 'drizzle-orm';
import { db, schema } from '../core/db';
import { member } from '../../db/auth-schema';
import { createTenant } from '../core/tenants';

/** The workspace a user lands in after logging in: the first one they joined. */
export async function firstWorkspaceFor(userId: string): Promise<string | null> {
  const rows = await db().select({ id: member.organizationId }).from(member)
    .where(eq(member.userId, userId)).orderBy(asc(member.createdAt)).limit(1);
  return rows[0]?.id ?? null;
}

/** Creates the tenant for a workspace. Safe to call twice. */
export async function createTenantForWorkspace(org: { id: string; name: string; slug: string }): Promise<void> {
  const existing = await db().select({ id: schema.tenants.id }).from(schema.tenants)
    .where(eq(schema.tenants.id, org.id)).limit(1);
  if (existing.length) return;
  await createTenant({ id: org.id, name: org.name, slug: org.slug });
}

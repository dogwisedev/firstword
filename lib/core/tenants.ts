// lib/core/tenants.ts — creating a tenant (called when a workspace is created). Tenant + settings row land atomically, so a
// tenant can never exist without settings (loadTenantContext inner-joins on it).
import { db, schema } from './db';

export async function createTenant(input: {
  id: string;                // the Better Auth organization id
  name: string;
  slug: string;
  features?: Record<string, boolean>;
}): Promise<string> {
  const { id } = input;
  await db().batch([
    db().insert(schema.tenants).values({ id, name: input.name, slug: input.slug, features: input.features ?? {} }),
    db().insert(schema.tenantSettings).values({ tenantId: id, brandName: input.name }),
  ]);
  return id;
}

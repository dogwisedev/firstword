// lib/core/tenants.ts — creating a tenant. Tenant + settings row land atomically, so a
// tenant can never exist without settings (loadTenantContext inner-joins on it).
import { db, schema } from './db';

export async function createTenant(input: {
  id?: string;               // pass the Better Auth organization id once auth exists
  name: string;
  slug: string;
  features?: Record<string, boolean>;
}): Promise<string> {
  const id = input.id ?? crypto.randomUUID();
  await db().batch([
    db().insert(schema.tenants).values({ id, name: input.name, slug: input.slug, features: input.features ?? {} }),
    db().insert(schema.tenantSettings).values({ tenantId: id, brandName: input.name }),
  ]);
  return id;
}

// lib/core/context.ts — the tenant context every engine function receives.
//
// The rule from here on: nothing under lib/ reads customer configuration from
// process.env. It reads it from ctx, which is loaded once per tenant run.
import { eq } from 'drizzle-orm';
import { db, schema } from './db';
import { tenantKey } from './keys';
import { ceilings, clamp } from './limits';

export type Tenant = typeof schema.tenants.$inferSelect;
export type TenantSettings = typeof schema.tenantSettings.$inferSelect;

export type TenantContext = {
  tenantId: string;
  tenant: Tenant;
  settings: TenantSettings;
  /** Daily limits after clamping to platform ceilings. */
  limits: { emailsPerSenderPerDay: number; textsPerNumberPerDay: number };
  feature: (name: string) => boolean;
  /** Redis key scoped to this tenant: ctx.key('activity') → "t:<id>:activity". */
  key: (...parts: (string | number)[]) => string;
};

export class TenantUnavailableError extends Error {
  constructor(public tenantId: string, public reason: string) {
    super(`Tenant ${tenantId} unavailable: ${reason}`);
  }
}

/** Statuses whose sends and triggers keep running. past_due gets a grace period via billing. */
const RUNNABLE = new Set<Tenant['status']>(['trialing', 'active', 'past_due']);

export async function loadTenantContext(tenantId: string): Promise<TenantContext> {
  const rows = await db()
    .select({ tenant: schema.tenants, settings: schema.tenantSettings })
    .from(schema.tenants)
    .innerJoin(schema.tenantSettings, eq(schema.tenantSettings.tenantId, schema.tenants.id))
    .where(eq(schema.tenants.id, tenantId))
    .limit(1);

  const row = rows[0];
  if (!row) throw new TenantUnavailableError(tenantId, 'not found');
  if (!RUNNABLE.has(row.tenant.status)) throw new TenantUnavailableError(tenantId, row.tenant.status);

  const c = ceilings();
  return {
    tenantId,
    tenant: row.tenant,
    settings: row.settings,
    limits: {
      emailsPerSenderPerDay: clamp(row.settings.emailsPerSenderPerDay, c.emailsPerSenderPerDay),
      textsPerNumberPerDay: clamp(row.settings.textsPerNumberPerDay, c.textsPerNumberPerDay),
    },
    feature: name => row.tenant.features?.[name] === true,
    key: (...parts) => tenantKey(tenantId, ...parts),
  };
}

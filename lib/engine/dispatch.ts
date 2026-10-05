// lib/engine/dispatch.ts — the 5-minute fan-out: one QStash job per workspace that can run.
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { Client } from '@upstash/qstash';
import { db, schema } from '../core/db';
import { runTenant } from './run';

const TICK_MS = 5 * 60 * 1000;

export async function runnableTenants(): Promise<string[]> {
  // HubSpot-mode workspaces with HubSpot connected, plus every Firstword-mode workspace.
  const T = schema.tenants, C = schema.connections;
  const rows = await db().selectDistinct({ id: T.id }).from(T)
    .leftJoin(C, and(eq(C.tenantId, T.id), eq(C.provider, 'hubspot'), eq(C.status, 'active')))
    .where(and(inArray(T.status, ['trialing', 'active', 'past_due']),
      or(eq(T.contactSource, 'firstword'), and(or(isNull(T.contactSource), eq(T.contactSource, 'hubspot')), isNotNull(C.id)))));
  return rows.map(r => r.id);
}

/**
 * With QStash: each workspace gets its own job (its own time limit, retries, and a cap of
 * 20 running at once). Without QStash (local development) the runs happen inline, one by one.
 */
export async function dispatch(now = Date.now()) {
  const tenants = await runnableTenants();
  const tick = Math.floor(now / TICK_MS);
  if (!process.env.QSTASH_TOKEN) {
    const results = [];
    for (const id of tenants) results.push(await runTenant(id));
    return { mode: 'inline' as const, tick, tenants: tenants.length, results };
  }
  const client = new Client({ token: process.env.QSTASH_TOKEN, ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}) });
  const url = `${process.env.APP_URL!.replace(/\/+$/, '')}/api/jobs/tenant-run`;
  await Promise.all(tenants.map(tenantId => client.publishJSON({
    url, body: { tenantId, tick },
    deduplicationId: `run-${tenantId}-${tick}`,   // a tick is never delivered twice
    retries: 2,
    flowControl: { key: 'tenant-run', parallelism: 20 },
  })));
  return { mode: 'qstash' as const, tick, tenants: tenants.length };
}

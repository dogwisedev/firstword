// lib/engine/run.ts — one workspace's run: triggers now, sending in the next patch.
import { loadTenantContext, TenantUnavailableError } from '../core/context';
import { acquireLock } from '../core/redis';
import { tenantKey } from '../core/keys';
import { getHubSpotConnection } from '../integrations/hubspot/connection';
import { runTriggers, type TriggerSummary } from './triggers';

export type RunResult = { tenantId: string; status: 'done' | 'busy' | 'skipped'; reason?: string; triggers?: TriggerSummary; ms: number };

/** Holds a lock for the run so a slow run never overlaps the next 5-minute tick. */
export async function runTenant(tenantId: string): Promise<RunResult> {
  const started = Date.now();
  const res = (status: RunResult['status'], extra: Partial<RunResult> = {}): RunResult => ({ tenantId, status, ms: Date.now() - started, ...extra });
  let ctx;
  try { ctx = await loadTenantContext(tenantId); }
  catch (err) { if (err instanceof TenantUnavailableError) return res('skipped', { reason: err.reason }); throw err; }
  const hubspot = await getHubSpotConnection(tenantId);
  if (hubspot?.status !== 'active') return res('skipped', { reason: 'hubspot_not_connected' });

  const release = await acquireLock(tenantKey(tenantId, 'run'), 290);
  if (!release) return res('busy');
  try {
    const triggers = await runTriggers(ctx);
    if (triggers.errors.length) console.error(`[engine] ${tenantId} trigger errors`, triggers.errors);
    return res('done', { triggers });
  } finally { await release(); }
}

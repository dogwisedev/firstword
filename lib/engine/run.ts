// lib/engine/run.ts — one workspace's run: triggers, then replies, then sending.
import { loadTenantContext, TenantUnavailableError } from '../core/context';
import { acquireLock } from '../core/redis';
import { tenantKey } from '../core/keys';
import { getHubSpotConnection } from '../integrations/hubspot/connection';
import { runTriggers, type TriggerSummary } from './triggers';
import { syncQuoContactsIfDue } from '../integrations/quo/contacts';
import { checkReplies } from './replies';
import { checkMailboxReplies } from './mail-replies';
import { sourceOf } from '../contacts/source';
import { sendDue, type SendSummary } from './send';

export type RunResult = { tenantId: string; status: 'done' | 'busy' | 'skipped'; reason?: string; triggers?: TriggerSummary; replies?: { replied: number }; send?: SendSummary; ms: number };

/** Holds a lock for the run so a slow run never overlaps the next 5-minute tick. */
export async function runTenant(tenantId: string): Promise<RunResult> {
  const started = Date.now();
  const res = (status: RunResult['status'], extra: Partial<RunResult> = {}): RunResult => ({ tenantId, status, ms: Date.now() - started, ...extra });
  let ctx;
  try { ctx = await loadTenantContext(tenantId); }
  catch (err) { if (err instanceof TenantUnavailableError) return res('skipped', { reason: err.reason }); throw err; }
  if (ctx.tenant.features?.sendingPaused) return res('skipped', { reason: 'sending_paused' });   // set in Backstage
  const source = sourceOf(ctx);
  if (!source) return res('skipped', { reason: 'no_contact_source' });
  if (source === 'hubspot' && (await getHubSpotConnection(tenantId))?.status !== 'active') return res('skipped', { reason: 'hubspot_not_connected' });

  const release = await acquireLock(tenantKey(tenantId, 'run'), 290);
  if (!release) return res('busy');
  try {
    // Order matters: stop triggers and replies first, so nobody gets a step they shouldn't.
    // Quo contacts first (every 30 minutes), so triggers see new people in the same run.
    if (source === 'firstword') try { await syncQuoContactsIfDue(tenantId); } catch (err) { console.error(`[engine] ${tenantId} Quo contact sync failed`, (err as Error).message); }
    const triggers = await runTriggers(ctx);
    let replies = { replied: 0 };
    if (source === 'hubspot') try { replies = await checkReplies(ctx); } catch (err) { console.error(`[engine] ${tenantId} reply check failed`, (err as Error).message); }
    // Replies in SMTP mailboxes' inboxes, in any kind of workspace.
    try { replies.replied += (await checkMailboxReplies(ctx)).replied; } catch (err) { console.error(`[engine] ${tenantId} inbox reply check failed`, (err as Error).message); }
    const send = await sendDue(ctx);
    if (triggers.errors.length || send.errors.length) console.error(`[engine] ${tenantId} errors`, [...triggers.errors, ...send.errors]);
    return res('done', { triggers, replies, send });
  } finally { await release(); }
}

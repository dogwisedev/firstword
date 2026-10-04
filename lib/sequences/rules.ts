// lib/sequences/rules.ts — what a sequence looks like on the wire, and what makes it ready to send.
//
// Drafts can be saved half-finished. Turning a sequence on runs readinessProblems(),
// and the save is refused with the list of problems until they're fixed.
import { z } from 'zod';

export const OPERATORS = ['eq', 'neq', 'contains', 'known', 'unknown', 'gt', 'lt', 'before', 'after'] as const;
export const NO_VALUE: ReadonlySet<string> = new Set(['known', 'unknown']);
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const VARIANT_KEYS = ['B', 'C', 'D'] as const;

/**
 * HubSpot search allows 5 OR-groups, 6 conditions per group, 18 in total. The engine adds one
 * hidden "modified since last check" condition to every group, so people get 5 and 13.
 */
export const LIMITS = { groups: 5, perGroup: 5, total: 13, steps: 20, triggers: 10, smsChars: 1600, perDay: 100000, waitDays: 365 } as const;

const condition = z.object({
  property: z.string().trim().max(100),
  operator: z.enum(OPERATORS),
  value: z.union([z.string().max(500), z.number()]).optional(),
});

const conditionGroups = z.array(z.array(condition).min(1).max(LIMITS.perGroup)).min(1).max(LIMITS.groups)
  .refine(g => g.flat().length <= LIMITS.total, `Use at most ${LIMITS.total} conditions in one trigger.`);

const step = z.object({
  id: z.string().optional(),
  channel: z.enum(['email', 'sms']),
  delayMinutes: z.number().int().min(0).max(365 * 24 * 60, 'A wait can be at most 365 days.'),
  subject: z.string().max(200).nullable().default(null),
  body: z.string().max(20000).default(''),
  /** 'design' = marketing email built in the designer (email only). */
  format: z.enum(['plain', 'design']).default('plain'),
  designId: z.string().nullable().default(null),
  /** A/B test: versions B, C, D. The step's own content is version A. */
  variants: z.array(z.object({
    key: z.enum(VARIANT_KEYS),
    subject: z.string().max(200).nullable().default(null),
    body: z.string().max(20000).default(''),
    designId: z.string().nullable().default(null),
  })).max(VARIANT_KEYS.length).default([])
    .refine(v => new Set(v.map(x => x.key)).size === v.length, 'Each version needs its own letter.'),
});

const trigger = z.object({
  id: z.string().optional(),
  kind: z.enum(['start', 'stop']),
  object: z.enum(['contact', 'deal']),
  conditions: conditionGroups,
  mode: z.enum(['new_only', 'include_existing']).default('new_only'),
  allowReenroll: z.boolean().default(false),
  dealContacts: z.enum(['primary', 'all']).default('primary'),
  active: z.boolean().default(true),
});

const minutes = z.number().int().min(0).max(24 * 60).nullable();

export const sequenceInput = z.object({
  version: z.number().int().min(1),
  name: z.string().trim().min(1, 'Give the sequence a name.').max(120),
  status: z.enum(['draft', 'active', 'paused', 'archived']),
  folderId: z.string().nullable(),
  senderRule: z.enum(['deal_owner', 'contact_owner', 'fixed']),
  fixedSenderId: z.string().nullable(),
  sendStartMins: minutes,
  sendEndMins: minutes,
  sendDays: z.array(z.enum(DAYS)).nullable(),
  maxEnrollPerDay: z.number().int().min(1, 'The daily enrollment limit must be at least 1.').max(100000, 'The daily enrollment limit can be at most 100,000.').nullable(),
  maxSendsPerDay: z.number().int().min(1, 'The daily sending limit must be at least 1.').max(100000, 'The daily sending limit can be at most 100,000.').nullable(),
  stopOnReply: z.boolean(),
  steps: z.array(step).max(LIMITS.steps),
  triggers: z.array(trigger).max(LIMITS.triggers),
});

export type SequenceInput = z.infer<typeof sequenceInput>;
export type StepInput = SequenceInput['steps'][number];
export type TriggerInput = SequenceInput['triggers'][number];

// ── Fields people can put in messages ───────────────────────────────────────
// {{contact.firstname}}, {{deal.amount}}, {{sender.first_name}}, with an optional
// fallback after a bar: {{contact.firstname | there}}.
export const TOKEN = /\{\{\s*([a-z]+)\.([a-z0-9_]+)\s*(?:\|([^}]*))?\}\}/gi;
export const SENDER_FIELDS = ['first_name', 'name', 'email', 'booking_link'] as const;

export function tokensIn(text: string): { ns: string; field: string; raw: string }[] {
  return [...text.matchAll(TOKEN)].map(m => ({ ns: m[1]!.toLowerCase(), field: m[2]!.toLowerCase(), raw: m[0] }));
}

/** Text with {{ … }} that doesn't parse as a field, e.g. "{{first name}}" or "{{contact}}". */
export function brokenTokens(text: string): string[] {
  const all = text.match(/\{\{[^}]*\}\}/g) ?? [];
  return all.filter(t => !new RegExp(`^${TOKEN.source}$`, 'i').test(t));
}

/** SMS segments: 160 characters (153 when split) for plain text, 70 (67) with emoji or accents. */
export function smsSegments(text: string): { chars: number; segments: number; unicode: boolean } {
  const gsm = /^[\n\r @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[~\]|€]*$/;
  const unicode = !gsm.test(text);
  const chars = [...text].length;
  const [single, multi] = unicode ? [70, 67] : [160, 153];
  return { chars, unicode, segments: chars === 0 ? 0 : chars <= single ? 1 : Math.ceil(chars / multi) };
}

// ── Readiness ───────────────────────────────────────────────────────────────
export function readinessProblems(s: SequenceInput, known?: { sender: string[]; workspace: string[] }): string[] {
  const p: string[] = [];
  if (s.steps.length === 0) p.push('Add at least one step.');

  s.steps.forEach((st, i) => {
    const design = st.channel === 'email' && st.format === 'design';
    const versions = [{ key: 'A', subject: st.subject, body: st.body, designId: st.designId }, ...(st.variants ?? [])];
    for (const v of versions) {
      const n = versions.length > 1 ? `Step ${i + 1}, version ${v.key}` : `Step ${i + 1}`;
      if (st.channel === 'email' && !v.subject?.trim()) p.push(`${n} needs a subject.`);
      if (design && !v.designId) p.push(`${n} needs a design. Choose one or create a new one.`);
      if (!design && !v.body.trim()) p.push(`${n} needs a message.`);
      if (st.channel === 'sms' && [...v.body].length > LIMITS.smsChars) p.push(`${n} is longer than ${LIMITS.smsChars} characters.`);
      for (const t of [...brokenTokens(v.subject ?? ''), ...brokenTokens(v.body)]) p.push(`${n}: ${t} isn't a field. Use the Insert field menu.`);
      for (const t of [...tokensIn(v.subject ?? ''), ...tokensIn(v.body)]) {
        if (!['contact', 'deal', 'sender', 'workspace'].includes(t.ns)) p.push(`${n}: ${t.raw} isn't a field. Fields start with contact., deal., sender. or workspace.`);
        else if (t.ns === 'sender' && !(known?.sender ?? (SENDER_FIELDS as readonly string[])).includes(t.field)) p.push(`${n}: ${t.raw} isn't a sender field. Add it in Settings → Fields.`);
        else if (t.ns === 'workspace' && known && !known.workspace.includes(t.field)) p.push(`${n}: ${t.raw} isn't a workspace field. Add it in Settings → Fields.`);
      }
    }
  });

  if (s.senderRule === 'fixed' && !s.fixedSenderId) p.push('Choose who sends this sequence.');
  if (s.sendStartMins != null && s.sendEndMins != null && s.sendStartMins >= s.sendEndMins) p.push('The sending window must end after it starts.');
  if (s.sendDays && s.sendDays.length === 0) p.push('Pick at least one sending day.');

  s.triggers.forEach((t, i) => {
    const n = `${t.kind === 'start' ? 'Start' : 'Stop'} trigger ${s.triggers.filter((x, j) => j <= i && x.kind === t.kind).length}`;
    for (const c of t.conditions.flat()) {
      if (!c.property) p.push(`${n}: choose a property for every condition.`);
      else if (!NO_VALUE.has(c.operator) && (c.value === undefined || String(c.value).trim() === '')) p.push(`${n}: "${c.property}" needs a value.`);
    }
  });
  return [...new Set(p)];
}

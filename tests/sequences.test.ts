import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { sequenceInput, readinessProblems, smsSegments, tokensIn, brokenTokens, type SequenceInput } from '../lib/sequences/rules';
type In = Partial<z.input<typeof sequenceInput>>;

const base = (o: In = {}): SequenceInput => sequenceInput.parse({
  version: 1, name: 'Welcome', status: 'draft', folderId: null, senderRule: 'deal_owner', fixedSenderId: null,
  sendStartMins: null, sendEndMins: null, sendDays: null, maxEnrollPerDay: null, maxSendsPerDay: null, stopOnReply: true,
  steps: [{ channel: 'email', delayMinutes: 0, subject: 'Hi {{contact.firstname | there}}', body: 'Thanks for reaching out.' }],
  triggers: [], ...o,
});

describe('readiness', () => {
  it('passes a complete sequence', () => expect(readinessProblems(base())).toEqual([]));
  it('needs a step, a subject and a message', () => {
    expect(readinessProblems(base({ steps: [] }))).toContain('Add at least one step.');
    const p = readinessProblems(base({ steps: [{ channel: 'email', delayMinutes: 0, subject: '', body: ' ' }] }));
    expect(p).toEqual(expect.arrayContaining(['Step 1 needs a subject.', 'Step 1 needs a message.']));
  });
  it('texts need no subject', () => {
    expect(readinessProblems(base({ steps: [{ channel: 'sms', delayMinutes: 60, subject: null, body: 'Hi {{contact.firstname}}' }] }))).toEqual([]);
  });
  it('catches mistyped fields', () => {
    const p = readinessProblems(base({ steps: [{ channel: 'email', delayMinutes: 0, subject: 'Hi {{first name}}', body: '{{owner.name}} and {{sender.phone}}' }] }));
    expect(p).toEqual(expect.arrayContaining([
      'Step 1: {{first name}} isn\'t a field. Use the Insert field menu.',
      expect.stringContaining('{{owner.name}} isn\'t a field'),
      'Step 1: {{sender.phone}} isn\'t a sender field. Add it in Settings → Fields.',
    ]));
  });
  it('checks sender, window, days and trigger values', () => {
    const p = readinessProblems(base({
      senderRule: 'fixed', sendStartMins: 600, sendEndMins: 540, sendDays: [],
      triggers: [{ kind: 'start', object: 'contact', conditions: [[{ property: 'lifecyclestage', operator: 'eq', value: '' }, { property: '', operator: 'known' }]], mode: 'new_only', allowReenroll: false, dealContacts: 'primary', active: true }],
    }));
    expect(p).toEqual(expect.arrayContaining([
      'Choose who sends this sequence.', 'The sending window must end after it starts.', 'Pick at least one sending day.',
      'Start trigger 1: "lifecyclestage" needs a value.', 'Start trigger 1: choose a property for every condition.',
    ]));
  });
});

describe('validation', () => {
  it('keeps room for the engine\'s own condition within HubSpot\'s limits', () => {
    const c = { property: 'x', operator: 'known' as const };
    const t = (groups: unknown[][]) => ({ kind: 'start', object: 'contact', conditions: groups });
    expect(() => base({ triggers: [t([Array(6).fill(c)])] as never })).toThrow();
    expect(() => base({ triggers: [t(Array(6).fill([c]))] as never })).toThrow();
    expect(() => base({ triggers: [t([Array(5).fill(c), Array(5).fill(c), Array(4).fill(c)])] as never })).toThrow(/13/);
    expect(() => base({ triggers: [t([Array(5).fill(c), Array(5).fill(c), Array(3).fill(c)])] as never })).not.toThrow();
  });
  it('rejects an empty name', () => expect(() => base({ name: '  ' })).toThrow(/name/));
});

describe('fields and SMS length', () => {
  it('reads fields with fallbacks', () => {
    expect(tokensIn('Hi {{ contact.FirstName | there }}, {{deal.amount}}')).toMatchObject([{ ns: 'contact', field: 'firstname' }, { ns: 'deal', field: 'amount' }]);
    expect(brokenTokens('{{contact.firstname}} {{oops}}')).toEqual(['{{oops}}']);
  });
  it('counts segments', () => {
    expect(smsSegments('a'.repeat(160))).toMatchObject({ segments: 1, unicode: false });
    expect(smsSegments('a'.repeat(161))).toMatchObject({ segments: 2 });
    expect(smsSegments('Hi 👋')).toMatchObject({ unicode: true, segments: 1 });
    expect(smsSegments('é'.repeat(70))).toMatchObject({ segments: 1, unicode: false });
  });
});

describe('limit messages', () => {
  it('says which limit is too high', () => {
    const r = sequenceInput.safeParse({ ...base(), maxEnrollPerDay: 500000 });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toBe('The daily enrollment limit can be at most 100,000.');
    const w = sequenceInput.safeParse({ ...base(), steps: [{ channel: 'sms', delayMinutes: 400 * 1440, subject: null, body: 'x' }] });
    expect(w.error!.issues[0]!.message).toBe('A wait can be at most 365 days.');
  });
});

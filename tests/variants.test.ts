import { describe, it, expect } from 'vitest';
import { pickVersion, versionsOf } from '../lib/engine/variants';
import { sequenceInput, readinessProblems } from '../lib/sequences/rules';

const step = { subject: 'A subject', body: 'A body', designId: null, variants: [{ key: 'B', subject: 'B subject', body: 'B body', designId: null }] };

describe('A/B versions', () => {
  it('always gives a contact the same version', () => {
    const v = versionsOf(step);
    for (const c of ['1', '42', '9001']) expect(pickVersion('s1', c, v)).toBe(pickVersion('s1', c, v));
  });
  it('splits contacts evenly', () => {
    const v = versionsOf({ ...step, variants: [...step.variants, { key: 'C', subject: 'C', body: 'C', designId: null }] });
    const n: Record<string, number> = { A: 0, B: 0, C: 0 };
    for (let i = 0; i < 9000; i++) n[pickVersion('step-x', String(100000 + i), v).key]!++;
    for (const k of ['A', 'B', 'C']) expect(n[k]).toBeGreaterThan(2700), expect(n[k]).toBeLessThan(3300);
  });
  it('checks every version before turning on', () => {
    const s = sequenceInput.parse({ version: 1, name: 'S', status: 'draft', folderId: null, senderRule: 'deal_owner', fixedSenderId: null,
      sendStartMins: null, sendEndMins: null, sendDays: null, maxEnrollPerDay: null, maxSendsPerDay: null, stopOnReply: true, triggers: [],
      steps: [{ channel: 'email', delayMinutes: 0, subject: 'Hi', body: 'Hello', variants: [{ key: 'B', subject: '', body: 'Hey {{oops}}' }] }] });
    expect(readinessProblems(s)).toEqual(['Step 1, version B needs a subject.', "Step 1, version B: {{oops}} isn't a field. Use the Insert field menu."]);
  });
  it('rejects two versions with the same letter', () => {
    expect(() => sequenceInput.parse({ version: 1, name: 'S', status: 'draft', folderId: null, senderRule: 'deal_owner', fixedSenderId: null,
      sendStartMins: null, sendEndMins: null, sendDays: null, maxEnrollPerDay: null, maxSendsPerDay: null, stopOnReply: true, triggers: [],
      steps: [{ channel: 'sms', delayMinutes: 0, body: 'x', variants: [{ key: 'B', body: 'y' }, { key: 'B', body: 'z' }] }] })).toThrow(/own letter/);
  });
});

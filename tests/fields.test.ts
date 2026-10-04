import { describe, it, expect } from 'vitest';
import { fieldKey, knownFields } from '../lib/fields/rules';
import { sequenceInput, readinessProblems } from '../lib/sequences/rules';
import { fillFields } from '../lib/engine/render';

describe('custom fields', () => {
  it('turns names into keys', () => {
    expect(fieldKey('Review link')).toBe('review_link');
    expect(fieldKey('  Direct phone #2 ')).toBe('direct_phone_2');
    expect(fieldKey('Café hours')).toBe('cafe_hours');
    expect(fieldKey('!!!')).toBe('');
  });
  it('checks sender and workspace fields against what exists', () => {
    const known = knownFields([{ scope: 'sender', key: 'direct_phone', label: 'Direct phone' }, { scope: 'workspace', key: 'review_link', label: 'Review link' }]);
    const s = sequenceInput.parse({ version: 1, name: 'S', status: 'draft', folderId: null, senderRule: 'deal_owner', fixedSenderId: null,
      sendStartMins: null, sendEndMins: null, sendDays: null, maxEnrollPerDay: null, maxSendsPerDay: null, stopOnReply: true, triggers: [],
      steps: [{ channel: 'email', delayMinutes: 0, subject: 'Hi', body: '{{sender.direct_phone}} {{sender.booking_link}} {{workspace.review_link}} {{workspace.nope}} {{sender.title}}' }] });
    expect(readinessProblems(s, known)).toEqual([
      "Step 1: {{workspace.nope}} isn't a workspace field. Add it in Settings → Fields.",
      "Step 1: {{sender.title}} isn't a sender field. Add it in Settings → Fields.",
    ]);
  });
  it('fills workspace fields', () => {
    expect(fillFields('Review us: {{workspace.review_link | our site}}', { contact: {}, deal: {}, sender: {}, workspace: { review_link: 'https://g.page/acme' } })).toBe('Review us: https://g.page/acme');
    expect(fillFields('Review us: {{workspace.review_link | our site}}', { contact: {}, deal: {}, sender: {} })).toBe('Review us: our site');
  });
});

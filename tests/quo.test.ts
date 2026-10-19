import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyQuoSignature, parseIncoming, STOP_WORDS, START_WORDS } from '../lib/integrations/quo/webhook';

const key = Buffer.from('a-signing-key-from-quo').toString('base64');
const sign = (body: string, ts: number) => `hmac;1;${ts};${createHmac('sha256', Buffer.from(key, 'base64')).update(`${ts}.${body}`).digest('base64')}`;

describe('Quo webhooks', () => {
  it('accepts a valid signature and rejects tampering, wrong keys and old requests', () => {
    const body = '{"type":"message.received"}', now = Date.now();
    expect(verifyQuoSignature(sign(body, now), body, key, now)).toBe(true);
    expect(verifyQuoSignature(sign(body, now), body + ' ', key, now)).toBe(false);
    expect(verifyQuoSignature(sign(body, now), body, Buffer.from('other').toString('base64'), now)).toBe(false);
    expect(verifyQuoSignature(sign(body, now - 20 * 60_000), body, key, now)).toBe(false);
    expect(verifyQuoSignature('garbage', body, key, now)).toBe(false);
  });
  it('understands STOP and START the way carriers do', () => {
    for (const t of ['STOP', 'stop', ' Stop. ', 'UNSUBSCRIBE', 'cancel', 'Quit!', 'stop all', 'opt out']) expect(STOP_WORDS.test(t)).toBe(true);
    for (const t of ['please stop by tomorrow', 'Stop the sequence? no, thursday works', 'Thanks']) expect(STOP_WORDS.test(t)).toBe(false);
    expect(START_WORDS.test('START')).toBe(true);
    expect(START_WORDS.test('start the job thursday')).toBe(false);
  });
  it('reads incoming texts, whichever field Quo uses for the words', () => {
    expect(parseIncoming({ type: 'message.received', data: { object: { from: '+15125550101', direction: 'incoming', text: 'Thursday works' } } })).toEqual({ from: '+15125550101', text: 'Thursday works' });
    expect(parseIncoming({ type: 'message.received', data: { object: { from: '+15125550101', body: 'STOP' } } })).toEqual({ from: '+15125550101', text: 'STOP' });
    expect(parseIncoming({ type: 'message.delivered', data: { object: { from: '+1' } } })).toBeNull();
    expect(parseIncoming({ type: 'message.received', data: { object: { from: '+15550001111', direction: 'outgoing', text: 'ours' } } })).toBeNull();
  });
});

import { describe, it, expect, beforeEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import { encrypt, decrypt, needsRotation, sign, verify, generateApiKey, hashApiKey } from '../lib/core/crypto';

const k1 = randomBytes(32).toString('base64');
const k2 = randomBytes(32).toString('base64');

beforeEach(() => {
  process.env.ENCRYPTION_KEYS = `v1:${k1}`;
  process.env.ENCRYPTION_KEY_ID = 'v1';
  process.env.TOKEN_SIGNING_SECRET = 'x'.repeat(40);
});

describe('encrypt / decrypt', () => {
  it('round-trips', () => {
    const c = encrypt('refresh-token-123', 't1:conn1');
    expect(c).not.toContain('refresh-token-123');
    expect(decrypt(c, 't1:conn1')).toBe('refresh-token-123');
  });

  it('refuses a token moved to another tenant or row', () => {
    const c = encrypt('secret', 't1:conn1');
    expect(() => decrypt(c, 't2:conn1')).toThrow();
    expect(() => decrypt(c, 't1:conn2')).toThrow();
  });

  it('refuses tampered ciphertext', () => {
    const [kid, iv, ct, tag] = encrypt('secret', 'ctx').split('.');
    const flipped = ct!.slice(0, -2) + (ct!.endsWith('AA') ? 'BB' : 'AA');
    expect(() => decrypt([kid, iv, flipped, tag].join('.'), 'ctx')).toThrow();
  });

  it('still decrypts old values after key rotation', () => {
    const old = encrypt('secret', 'ctx');
    process.env.ENCRYPTION_KEYS = `v1:${k1},v2:${k2}`;
    process.env.ENCRYPTION_KEY_ID = 'v2';
    expect(decrypt(old, 'ctx')).toBe('secret');
    expect(needsRotation(old)).toBe(true);
    expect(needsRotation(encrypt('secret', 'ctx'))).toBe(false);
  });

  it('rejects a short key', () => {
    process.env.ENCRYPTION_KEYS = `v1:${randomBytes(16).toString('base64')}`;
    expect(() => encrypt('x', 'ctx')).toThrow(/32 bytes/);
  });
});

describe('signed tokens', () => {
  it('verifies its own tokens and rejects edits', () => {
    const t = sign('t1|contact42|step3');
    expect(verify(t)).toBe('t1|contact42|step3');
    const forged = Buffer.from('t1|contact43|step3').toString('base64url') + t.slice(t.lastIndexOf('.'));
    expect(verify(forged)).toBeNull();
    expect(verify('garbage')).toBeNull();
  });
});

describe('api keys', () => {
  it('stores only a hash', () => {
    const { key, prefix, hash } = generateApiKey();
    expect(key.startsWith(prefix)).toBe(true);
    expect(hash).toBe(hashApiKey(key));
    expect(hash).not.toContain(key);
  });
});

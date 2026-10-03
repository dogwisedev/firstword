// lib/core/crypto.ts — encryption for OAuth tokens, plus API-key hashing and signed tokens.
//
// ENCRYPTION_KEYS   comma-separated "<id>:<base64 32-byte key>", e.g. "v1:abc...,v2:def..."
// ENCRYPTION_KEY_ID the id new values are encrypted with, e.g. "v2"
//
// Rotation: add v2 to ENCRYPTION_KEYS, set ENCRYPTION_KEY_ID=v2, redeploy. Old values
// still decrypt with v1 and get re-encrypted with v2 the next time they're written.
// Remove v1 only once nothing references it.
//
// Ciphertext format: "<keyId>.<iv>.<ciphertext>.<tag>" (base64url parts), AES-256-GCM.
// `context` is bound as additional authenticated data: pass e.g. `${tenantId}:${connectionId}`
// so a token copied into another tenant's row fails to decrypt instead of working.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

type Keyring = { current: string; keys: Map<string, Buffer> };
let cached: { raw: string; ring: Keyring } | null = null;

function keyring(): Keyring {
  const raw = `${process.env.ENCRYPTION_KEYS || ''}|${process.env.ENCRYPTION_KEY_ID || ''}`;
  if (cached?.raw === raw) return cached.ring;

  const keys = new Map<string, Buffer>();
  for (const entry of (process.env.ENCRYPTION_KEYS || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const at = entry.indexOf(':');
    if (at < 1) throw new Error('ENCRYPTION_KEYS entries must look like "v1:<base64 key>"');
    const id = entry.slice(0, at);
    const key = Buffer.from(entry.slice(at + 1), 'base64');
    if (key.length !== 32) throw new Error(`Encryption key "${id}" must be 32 bytes (got ${key.length})`);
    keys.set(id, key);
  }
  const current = (process.env.ENCRYPTION_KEY_ID || '').trim();
  if (!keys.has(current)) throw new Error(`ENCRYPTION_KEY_ID "${current}" is not in ENCRYPTION_KEYS`);

  const ring = { current, keys };
  cached = { raw, ring };
  return ring;
}

export function encrypt(plaintext: string, context: string): string {
  const { current, keys } = keyring();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keys.get(current)!, iv);
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [current, iv.toString('base64url'), ct.toString('base64url'), tag.toString('base64url')].join('.');
}

export function decrypt(payload: string, context: string): string {
  const parts = payload.split('.');
  if (parts.length !== 4) throw new Error('Malformed ciphertext');
  const [keyId, iv, ct, tag] = parts as [string, string, string, string];
  const key = keyring().keys.get(keyId);
  if (!key) throw new Error(`Unknown encryption key "${keyId}"`);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAAD(Buffer.from(context, 'utf8'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64url')), decipher.final()]).toString('utf8');
}

/** True if this value was encrypted with an older key and should be re-encrypted on next write. */
export function needsRotation(payload: string): boolean {
  return payload.split('.')[0] !== keyring().current;
}

// ── API keys ────────────────────────────────────────────────────────────────
export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = `fw_live_${randomBytes(24).toString('base64url')}`;
  return { key, prefix: key.slice(0, 12), hash: hashApiKey(key) };
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

// ── Signed tokens (unsubscribe, open pixel, click redirect) ─────────────────
// TOKEN_SIGNING_SECRET signs "<payload>" so links can't be forged or edited to hit
// another contact or another tenant. Payload should include the tenant id.
function signingSecret(): string {
  const s = process.env.TOKEN_SIGNING_SECRET;
  if (!s || s.length < 32) throw new Error('TOKEN_SIGNING_SECRET must be set (32+ characters)');
  return s;
}

export function sign(payload: string): string {
  const mac = createHmac('sha256', signingSecret()).update(payload).digest('base64url').slice(0, 22);
  return `${Buffer.from(payload, 'utf8').toString('base64url')}.${mac}`;
}

/** Returns the payload if the signature is valid, otherwise null. */
export function verify(token: string): string | null {
  const dot = token.lastIndexOf('.');
  if (dot < 1) return null;
  let payload: string;
  try { payload = Buffer.from(token.slice(0, dot), 'base64url').toString('utf8'); } catch { return null; }
  const expected = createHmac('sha256', signingSecret()).update(payload).digest('base64url').slice(0, 22);
  const given = token.slice(dot + 1);
  if (given.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected)) ? payload : null;
}

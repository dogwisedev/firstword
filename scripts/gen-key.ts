// npm run gen-key — prints a fresh 32-byte key and a signing secret for .env / Vercel.
import { randomBytes } from 'node:crypto';

console.log(`ENCRYPTION_KEYS=v1:${randomBytes(32).toString('base64')}`);
console.log('ENCRYPTION_KEY_ID=v1');
console.log(`TOKEN_SIGNING_SECRET=${randomBytes(32).toString('base64url')}`);
console.log(`BETTER_AUTH_SECRET=${randomBytes(32).toString('base64url')}`);

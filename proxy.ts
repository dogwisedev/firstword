// proxy.ts — runs before routing. A /backstage address with the wrong key is served the
// exact same "not found" as any address that doesn't exist, so nothing reveals that
// Backstage is there. (The page itself still checks the key, the login and the admin list.)
import { NextResponse, type NextRequest } from 'next/server';

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function proxy(req: NextRequest) {
  // The app's own address opens the app; the marketing site lives at firstword.io.
  if (req.nextUrl.pathname === '/') {
    return (req.headers.get('host') ?? '').startsWith('app.') ? NextResponse.redirect(new URL('/app', req.url)) : NextResponse.next();
  }
  const key = req.nextUrl.pathname.split('/')[2] ?? '';
  const expected = process.env.BACKSTAGE_KEY ?? '';
  if (expected.length >= 20 && sameString(key, expected)) return NextResponse.next();
  return NextResponse.rewrite(new URL('/__nf', req.url));
}

export const config = { matcher: ['/', '/backstage/:path*'] };

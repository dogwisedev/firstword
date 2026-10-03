// lib/core/http.ts — small request helpers for API routes.

/** True when a state-changing request comes from our own pages (blocks cross-site form posts). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const allowed = [process.env.APP_URL, ...(process.env.TRUSTED_ORIGINS || '').split(',')]
    .map(s => s?.trim()).filter(Boolean).map(s => new URL(s!).origin);
  return allowed.includes(origin);
}

// lib/core/errors.ts — recognising database errors. The ORM wraps the driver's error, so the
// constraint name can sit on the error, its cause, or only in a message; check them all.
export function isUniqueViolation(err: unknown, constraint: string): boolean {
  for (let e: unknown = err, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const x = e as { code?: string; constraint?: string; message?: string; detail?: string };
    if (x.constraint === constraint) return true;
    if (x.code === '23505' && `${x.message ?? ''} ${x.detail ?? ''}`.includes(constraint)) return true;
    if (typeof x.message === 'string' && x.message.includes(constraint)) return true;
  }
  return false;
}

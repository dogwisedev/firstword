// lib/core/api.ts — shared helpers for JSON API routes.
import { z } from 'zod';
import { sameOrigin } from './http';

export const json = (body: unknown, status = 200) => Response.json(body, { status });
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

/** Parses the JSON body with a schema. Returns the data, or a 400 Response listing what's wrong. */
export async function readBody<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T> | Response> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return fail(400, 'invalid_json'); }
  const r = schema.safeParse(raw);
  if (!r.success) return fail(400, 'invalid', { problems: r.error.issues.map(i => withPlace(i.path, i.message)) });
  return r.data;
}

/** Prefixes a validation message with where it is, e.g. "Step 2: …", so people know what to fix. */
function withPlace(path: (string | number)[], message: string): string {
  const [head, index] = path;
  if (head === 'steps' && typeof index === 'number') return `Step ${index + 1}: ${message}`;
  if (head === 'triggers' && typeof index === 'number') return `Trigger ${index + 1}: ${message}`;
  return message;
}

/** For POST/PUT/PATCH/DELETE: refuses requests that don't come from our own pages. */
export const originCheck = (req: Request) => (sameOrigin(req) ? null : fail(403, 'bad_origin'));

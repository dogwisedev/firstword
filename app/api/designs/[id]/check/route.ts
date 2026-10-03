// POST /api/designs/:id/check — spam check and plain-text version for unsaved builder content.
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { json, originCheck, readBody } from '@/lib/core/api';
import { checkEmail } from '@/lib/designs/spamcheck';
import { htmlToText, sanitizeEmailHtml } from '@/lib/designs/html';
import { MAX_HTML_BYTES } from '@/lib/designs/store';

export const POST = withWorkspace(async (_ws, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ html: z.string().max(MAX_HTML_BYTES * 2), subject: z.string().max(200).nullable().optional() }));
  if (body instanceof Response) return body;
  const html = sanitizeEmailHtml(body.html);
  return json({ ...checkEmail({ subject: body.subject ?? 'Subject', html }), text: htmlToText(html) });
});

// POST /api/connections/smtp — connect (or update) your own mailbox by SMTP. Firstword logs in
// to check the settings before saving them; the password is stored encrypted.
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { audit } from '@/lib/core/audit';
import { connectSmtp, SmtpError, SMTP_PORTS } from '@/lib/integrations/smtp/connection';
import { IMAP_PORTS } from '@/lib/integrations/smtp/imap';
import { ensureMemberSender, sourceOf } from '@/lib/contacts/source';

export const maxDuration = 30;

export const POST = withWorkspace(async ({ user, ctx }, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({
    email: z.string().trim().email('Enter the email address you send from.').max(254),
    host: z.string().trim().min(3, 'Enter the outgoing (SMTP) server.').max(253),
    port: z.coerce.number().refine(p => (SMTP_PORTS as readonly number[]).includes(p), 'Use port 465 or 587.'),
    username: z.string().trim().min(1, 'Enter the username, usually your full email address.').max(254),
    password: z.string().min(1, 'Enter the password.').max(500),
    imapHost: z.string().trim().max(253).optional().transform(v => v || undefined),
    imapPort: z.coerce.number().refine(p => (IMAP_PORTS as readonly number[]).includes(p), 'Use port 993 or 143 for incoming mail.').optional(),
  }));
  if (body instanceof Response) return body;
  if (sourceOf(ctx) !== 'hubspot') await ensureMemberSender(ctx.tenantId, { id: user.id, email: user.email, name: user.name });
  try {
    const r = await connectSmtp({ tenantId: ctx.tenantId, userId: user.id, ...body });
    await audit(ctx.tenantId, user.id, 'smtp.connected', r.email, { host: body.host, port: body.port, replies: Boolean(body.imapHost) });
    return json({ ok: true, ...r });
  } catch (err) {
    if (err instanceof SmtpError) return fail(400, 'smtp_' + err.kind, { problems: [err.message] });
    throw err;
  }
});

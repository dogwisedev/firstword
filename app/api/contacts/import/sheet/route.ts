// POST /api/contacts/import/sheet — reads a Google Sheet shared "anyone with the link", as CSV.
// Only Google Sheets addresses are fetched (never an arbitrary URL), with a size and time limit.
import { z } from 'zod';
import { withWorkspace } from '@/lib/auth/session';
import { fail, json, originCheck, readBody } from '@/lib/core/api';
import { sheetCsvUrl } from '@/lib/import/save';

const MAX_BYTES = 10 * 1024 * 1024;
const NOT_SHARED = 'Firstword couldn’t open that sheet. In Google Sheets, click Share and set General access to “Anyone with the link”, or use File → Share → Publish to web as CSV.';

export const POST = withWorkspace(async (_s, req) => {
  const bad = originCheck(req); if (bad) return bad;
  const body = await readBody(req, z.object({ url: z.string().max(2000) }));
  if (body instanceof Response) return body;
  const url = sheetCsvUrl(body.url);
  if (!url) return fail(400, 'invalid', { problems: ['That isn’t a Google Sheets link. Copy the address from your browser while the sheet is open.'] });
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { Accept: 'text/csv' } });
    const host = new URL(res.url).hostname;
    if (!res.ok || !(host === 'docs.google.com' || host.endsWith('.googleusercontent.com'))) return fail(400, 'not_shared', { problems: [NOT_SHARED] });
    if (!(res.headers.get('content-type') ?? '').includes('csv')) return fail(400, 'not_shared', { problems: [NOT_SHARED] });
    const buf = await res.arrayBuffer();
    if (buf.byteLength > MAX_BYTES) return fail(413, 'too_big', { problems: ['That sheet is over 10 MB. Split it into smaller sheets.'] });
    return json({ text: new TextDecoder().decode(buf) });
  } catch { return fail(502, 'unavailable', { problems: ['Google didn’t respond. Try again in a moment.'] }); }
});

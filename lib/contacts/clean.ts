// lib/contacts/clean.ts — tidying emails and phones. No database access, so the browser
// (import preview) and the server share exactly the same rules.
/** Phones become +1XXXXXXXXXX (US/Canada default) when they clearly are; otherwise kept as typed. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.replace(/(ext\.?|x)\s*\d+$/i, '').trim();
  const digits = s.replace(/\D/g, '');
  if (!digits) return null;
  if (s.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return digits.length >= 7 ? `+${digits}` : null;
}
export const normalizeEmail = (raw: string | null | undefined) => {
  const e = raw?.trim().replace(/^mailto:/i, '').toLowerCase();
  return e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : null;
};


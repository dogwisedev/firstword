import { describe, it, expect } from 'vitest';
import { normalizePhone, normalizeEmail } from '../lib/contacts/store';
import { contactMatches, ADDED } from '../lib/contacts/source';

const c = (over: Record<string, unknown> = {}) => ({ id: 'c1', tenantId: 't', email: 'jo@x.com', phone: '+15125550101', firstName: 'Jo', lastName: null, ownerSenderId: null, timezone: null,
  fields: { status: 'Quoted', amount: '$1,200' }, source: 'import', sourceRef: null, consentNote: null, createdAt: new Date('2026-10-05T10:00:00Z'), updatedAt: new Date('2026-10-05T10:00:00Z'), ...over }) as never;

describe('Firstword contacts', () => {
  it('cleans phones and emails', () => {
    expect(normalizePhone('(512) 555-0101')).toBe('+15125550101');
    expect(normalizePhone('1-512-555-0101 x23')).toBe('+15125550101');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('call me')).toBeNull();
    expect(normalizeEmail(' MAILTO:Jo@X.com ')).toBe('jo@x.com');
    expect(normalizeEmail('not an email')).toBeNull();
  });
  it('matches spreadsheet columns, ignoring case', () => {
    expect(contactMatches([[{ property: 'status', operator: 'eq', value: 'quoted' }]], c(), null)).toBe(true);
    expect(contactMatches([[{ property: 'status', operator: 'eq', value: 'Booked' }]], c(), null)).toBe(false);
    expect(contactMatches([[{ property: 'amount', operator: 'gt', value: '1000' }]], c(), null)).toBe(true);
    expect(contactMatches([[{ property: 'lastname', operator: 'unknown' }]], c(), null)).toBe(true);
    expect(contactMatches([[{ property: 'firstname', operator: 'eq', value: 'Al' }], [{ property: 'email', operator: 'contains', value: '@x.' }]], c(), null)).toBe(true);
  });
  it('treats "anyone new" as created after the trigger started looking', () => {
    const since = Date.parse('2026-10-05T09:00:00Z');
    expect(contactMatches([[{ property: ADDED, operator: 'known' }]], c(), since)).toBe(true);
    expect(contactMatches([[{ property: ADDED, operator: 'known' }]], c({ createdAt: new Date('2026-10-04T10:00:00Z') }), since)).toBe(false);
  });
});

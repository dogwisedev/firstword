import { describe, it, expect } from 'vitest';
import { fillFields, fieldsUsed, textToHtml, trackLinks, marketingFooter } from '../lib/engine/render';
import { hubspotTimezone, nextSendTime } from '../lib/engine/schedule';

const v = { contact: { firstname: 'Dana', lastname: '', company: 'R&D <Ltd>' }, deal: { amount: '1200' }, sender: { first_name: 'Sam', booking_link: 'https://cal.example/sam' } };

describe('filling in fields', () => {
  it('uses values, fallbacks, and blanks', () => {
    expect(fillFields('Hi {{contact.firstname | there}}, {{ contact.LastName | friend }}! {{deal.amount}} {{contact.missing}}.', v)).toBe('Hi Dana, friend! 1200 .');
  });
  it('escapes values in HTML but not in text', () => {
    expect(fillFields('{{contact.company}}', v, true)).toBe('R&amp;D &lt;Ltd&gt;');
    expect(fillFields('{{contact.company}}', v)).toBe('R&D <Ltd>');
  });
  it('lists the HubSpot properties needed', () => {
    expect(fieldsUsed(['Hi {{contact.firstname}}', '{{deal.amount}} {{sender.name}} {{contact.firstname}}'])).toEqual({ contact: ['firstname'], deal: ['amount'] });
  });
});

describe('email HTML', () => {
  it('turns a plain email into simple HTML with clickable links', () => {
    const h = textToHtml('Hi Dana,\n\nBook here: https://cal.example/sam.\nThanks');
    expect(h).toContain('<p style="margin:0 0 1em">Hi Dana,</p>');
    expect(h).toContain('<a href="https://cal.example/sam">https://cal.example/sam</a>.<br>Thanks');
  });
  it('tracks links but leaves unsubscribe and mailto links alone', () => {
    const h = trackLinks('<a href="https://x.io/a?b=1&amp;c=2">A</a><a href="https://app.firstword.io/u/T">Unsub</a><a href="mailto:a@b.c">M</a>',
      u => `https://app.firstword.io/t/c/${encodeURIComponent(u)}`, u => u.includes('/u/'));
    expect(h).toContain('href="https://app.firstword.io/t/c/https%3A%2F%2Fx.io%2Fa%3Fb%3D1%26c%3D2"');
    expect(h).toContain('href="https://app.firstword.io/u/T"');
    expect(h).toContain('href="mailto:a@b.c"');
  });
  it('builds the footer with the address and unsubscribe link', () => {
    const f = marketingFooter({ brand: 'Acme', address: '12 Harbor St\nAustin TX', unsubscribeUrl: 'https://app.firstword.io/u/T' });
    expect(f.html).toContain('12 Harbor St<br>Austin TX');
    expect(f.text).toContain('Unsubscribe: https://app.firstword.io/u/T');
  });
});

describe('sending hours', () => {
  const w = { start: 9 * 60, end: 17 * 60, days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] };
  it('reads HubSpot timezones', () => {
    expect(hubspotTimezone('america_slash_new_york')).toBe('America/New_York');
    expect(hubspotTimezone('America/Chicago')).toBe('America/Chicago');
    expect(hubspotTimezone('nonsense')).toBeNull();
  });
  it('sends now inside the window', () => {
    const now = new Date('2026-10-06T15:00:00Z'); // Tue 11:00 New York
    expect(nextSendTime(now, 'America/New_York', w)).toEqual(now);
  });
  it('waits for the morning, and skips the weekend', () => {
    expect(nextSendTime(new Date('2026-10-06T23:00:00Z'), 'America/New_York', w).toISOString()).toBe('2026-10-07T13:00:00.000Z'); // Tue 7pm -> Wed 9am
    expect(nextSendTime(new Date('2026-10-09T22:00:00Z'), 'America/New_York', w).toISOString()).toBe('2026-10-12T13:00:00.000Z'); // Fri 6pm -> Mon 9am
  });
  it('handles the daylight-saving change', () => {
    // US clocks go back on Sun 1 Nov 2026; Mon 9am New York is then 14:00 UTC.
    expect(nextSendTime(new Date('2026-10-30T22:00:00Z'), 'America/New_York', w).toISOString()).toBe('2026-11-02T14:00:00.000Z');
  });
});

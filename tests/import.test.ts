import { describe, it, expect } from 'vitest';
import { cellText, cleanRows, dedupe, emailSuggestion, findHeaderRow, guessMapping, splitFullName, tidyName } from '../lib/import/normalize';

describe('import: finding and matching columns', () => {
  it('skips title rows to find the real headers', () => {
    const rows = [['Customer list 2026'], [], ['Customer', 'E-mail', 'Cell', 'Job type'], ['Jo Smith', 'jo@x.com', '512 555 0101', 'Leak']];
    expect(findHeaderRow(rows)).toBe(2);
  });
  it('recognises the many ways people name columns', () => {
    const m = guessMapping(['Given name', 'SURNAME', 'Email Address', 'Mobile Phone', 'Assigned to', 'Job type', ''], [['A', 'B', 'a@b.co', '5125550101', 'x', 'Leak', 'z']]);
    expect(m.map(x => x.target)).toEqual(['firstName', 'lastName', 'email', 'phone', 'owner', 'custom', 'custom']);
    expect(m[5]!.key).toBe('job_type');
  });
  it('guesses email and phone from the values when headers are useless', () => {
    const m = guessMapping(['A', 'B'], [['jo@x.com', '(512) 555-0101'], ['al@y.org', '512.555.0102']]);
    expect(m.map(x => x.target)).toEqual(['email', 'phone']);
  });
});

describe('import: cleaning values', () => {
  it('tidies cells, names and full names', () => {
    expect(cellText('  N/A ')).toBe(''); expect(cellText('#VALUE!')).toBe(''); expect(cellText(new Date('2026-03-04T00:00:00Z'))).toBe('2026-03-04');
    expect(tidyName('JOHN SMITH')).toBe('John Smith'); expect(tidyName("mary o'neil")).toBe("Mary O'Neil"); expect(tidyName('mcdonald')).toBe('McDonald'); expect(tidyName('DeShawn')).toBe('DeShawn');
    expect(splitFullName('Smith, John')).toEqual({ first: 'John', last: 'Smith' }); expect(splitFullName('Dr. Ana de la Cruz')).toEqual({ first: 'Ana', last: 'de la Cruz' });
  });
  it('suggests (never applies) email typo fixes', () => {
    expect(emailSuggestion('jo@gmial.com')).toBe('jo@gmail.com'); expect(emailSuggestion('jo@hotmal.com')).toBe('jo@hotmail.com');
    expect(emailSuggestion('jo@gmail.com')).toBeUndefined(); expect(emailSuggestion('jo@acmeplumbing.com')).toBeUndefined();
  });
  it('cleans a messy sheet and explains every change', () => {
    const rows = [
      ['Name', 'Email', 'Phone', 'Visit date', 'Quote'],
      ['JOHN SMITH ', ' MAILTO:John.Smith@GMAIL.com', '(512) 555-0101 x23', '13/03/26', '$1,200.00'],
      ['mary o\'neil', 'mary@gmial.com; mary@work.com', '512.555.0102', '04/03/26', '$950'],
      ['Nobody', 'not-an-email', 'call me', '', ''],
      ['', '', '', '', ''],
    ];
    const out = cleanRows(rows, 0, guessMapping(rows[0] as string[], rows.slice(1)));
    expect(out).toHaveLength(3);
    expect(out[0]).toMatchObject({ line: 2, firstName: 'John', lastName: 'Smith', email: 'john.smith@gmail.com', phone: '+15125550101', fields: { phone_extension: '23', visit_date: '2026-03-13', quote: '1200.00' } });
    expect(out[1]).toMatchObject({ email: 'mary@gmial.com', suggestion: 'mary@gmail.com', fields: { other_email: 'mary@work.com', visit_date: '2026-03-04' } });
    expect(out[2]!.problems).toEqual(['No email or phone, so this person can’t be contacted', 'Email doesn’t look right: not-an-email', 'Phone doesn’t look right: call me']);
  });
  it('merges the same person, even when linked through another row', () => {
    const rows = [['Email', 'Phone', 'First name'], ['a@x.com', '', 'Al'], ['', '5125550101', ''], ['A@X.com', '5125550101', 'Alan']];
    const { rows: out, merged } = dedupe(cleanRows(rows, 0, guessMapping(rows[0] as string[], rows.slice(1))));
    expect(merged).toBe(2);
    expect(out.map(r => [r.email, r.phone, r.firstName])).toEqual([['a@x.com', '+15125550101', 'Al']]);
  });
});

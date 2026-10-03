import { describe, it, expect } from 'vitest';
import { isUniqueViolation } from '../lib/core/errors';

describe('unique violations', () => {
  it('finds the constraint however the error is wrapped', () => {
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "enrollments_one_active_uq"'), { code: '23505', constraint: 'enrollments_one_active_uq' });
    const wrapped = Object.assign(new Error('Failed query: insert into "enrollments" ...'), { cause: pg });
    expect(isUniqueViolation(pg, 'enrollments_one_active_uq')).toBe(true);
    expect(isUniqueViolation(wrapped, 'enrollments_one_active_uq')).toBe(true);
    expect(isUniqueViolation(wrapped, 'tenants_hubspot_portal_uq')).toBe(false);
    expect(isUniqueViolation(new Error('Failed query: something else'), 'enrollments_one_active_uq')).toBe(false);
  });
});

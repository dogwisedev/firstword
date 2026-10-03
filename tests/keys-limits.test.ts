import { describe, it, expect } from 'vitest';
import { tenantKey, platformKey } from '../lib/core/keys';
import { clamp, perRun, warmupCap } from '../lib/core/limits';

describe('redis keys', () => {
  it('scopes keys to the tenant', () => {
    expect(tenantKey('abc-123', 'activity')).toBe('t:abc-123:activity');
    expect(platformKey('dispatch', 'last')).toBe('p:dispatch:last');
  });
  it('never builds a shared key from a missing tenant id', () => {
    expect(() => tenantKey('', 'activity')).toThrow();
    expect(() => tenantKey('a:b', 'activity')).toThrow();
    expect(() => tenantKey(undefined as unknown as string, 'x')).toThrow();
  });
});

describe('limits', () => {
  it('clamps to the ceiling', () => {
    expect(clamp(5000, 1500)).toBe(1500);
    expect(clamp(300, 1500)).toBe(300);
    expect(clamp(null, 1500)).toBe(1500);
  });
  it('spreads a daily cap across the window', () => {
    expect(perRun(300, 600)).toBe(3);   // 10h window, 120 runs
    expect(perRun(10, 600)).toBe(1);    // small caps still progress
    expect(perRun(0, 600)).toBe(0);
  });
  it('ramps a new mailbox up', () => {
    const start = new Date('2026-10-01T00:00:00Z');
    expect(warmupCap(300, start, new Date('2026-10-01T12:00:00Z'))).toBe(25);
    expect(warmupCap(300, start, new Date('2026-10-03T12:00:00Z'))).toBe(100);
    expect(warmupCap(300, start, new Date('2026-10-10T00:00:00Z'))).toBe(300);
  });
});

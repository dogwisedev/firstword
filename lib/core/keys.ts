// lib/core/keys.ts — the only place Redis key names are built.
//
//   t:<tenantId>:<...>   anything belonging to a customer
//   p:<...>              platform-wide (dispatcher state, MCP OAuth codes)
//
// Rejecting empty or colon-containing ids means a missing tenant id can never quietly
// collapse into a shared key like "t::activity".
const SAFE = /^[A-Za-z0-9_-]+$/;

export function tenantKey(tenantId: string, ...parts: (string | number)[]): string {
  if (!tenantId || !SAFE.test(tenantId)) throw new Error(`Invalid tenant id for Redis key: "${tenantId}"`);
  if (parts.length === 0) throw new Error('tenantKey needs at least one part');
  return ['t', tenantId, ...parts.map(String)].join(':');
}

export function platformKey(...parts: (string | number)[]): string {
  if (parts.length === 0) throw new Error('platformKey needs at least one part');
  return ['p', ...parts.map(String)].join(':');
}

import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../lib/integrations/hubspot/api', () => ({
  hubspotJson: vi.fn(async (_t: string, path: string) => path === '/crm/v3/pipelines/deals' ? { results: [
    { id: 'default', label: 'Sales Pipeline', stages: [{ id: '1001', label: 'Prospecting' }, { id: 'closedwon', label: 'Closed won' }, { id: 'x', label: 'Old', archived: true }] },
    { id: '777', label: 'Renewals', stages: [{ id: '2001', label: 'Prospecting' }] },
    { id: 'gone', label: 'Archived pipeline', archived: true, stages: [{ id: '9', label: 'Nope' }] },
  ] } : ({ results: [
    { name: 'hubspot_owner_id', label: 'Deal owner', type: 'enumeration', fieldType: 'select', groupName: 'deal', referencedObjectType: 'OWNER', options: [] },
    { name: 'dealstage', label: 'Deal Stage', type: 'enumeration', fieldType: 'radio', groupName: 'deal', options: [] },
    { name: 'pipeline', label: 'Pipeline', type: 'enumeration', fieldType: 'select', groupName: 'deal', options: [] },
  ] })),
  listOwners: vi.fn(async () => [
    { id: '502', email: 'sam@x.test', firstName: 'Sam', lastName: 'Reed' },
    { id: '501', email: 'alma@firstword.io', firstName: 'Alma', lastName: 'S' },
    { id: '503', email: 'old@x.test', archived: true },
  ]),
}));
vi.mock('../lib/core/redis', () => ({ redis: () => { throw new Error('no redis in tests'); } }));

afterEach(() => vi.clearAllMocks());

describe('HubSpot properties', () => {
  it('fills owner, deal stage and pipeline dropdowns, storing IDs', async () => {
    const { listProperties } = await import('../lib/integrations/hubspot/properties');
    const props = await listProperties('t1', 'deal');
    expect(props.find(p => p.name === 'hubspot_owner_id')!.options).toEqual([{ value: '501', label: 'Alma S' }, { value: '502', label: 'Sam Reed' }]);
    expect(props.find(p => p.name === 'dealstage')!.options).toEqual([
      { value: '1001', label: 'Prospecting (Sales Pipeline)' }, { value: 'closedwon', label: 'Closed won (Sales Pipeline)' }, { value: '2001', label: 'Prospecting (Renewals)' }]);
    expect(props.find(p => p.name === 'pipeline')!.options).toEqual([{ value: 'default', label: 'Sales Pipeline' }, { value: '777', label: 'Renewals' }]);
  });
});

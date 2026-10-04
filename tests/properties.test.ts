import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../lib/integrations/hubspot/api', () => ({
  hubspotJson: vi.fn(async () => ({ results: [
    { name: 'hubspot_owner_id', label: 'Deal owner', type: 'enumeration', fieldType: 'select', groupName: 'deal', referencedObjectType: 'OWNER', options: [] },
    { name: 'dealstage', label: 'Deal Stage', type: 'enumeration', fieldType: 'radio', groupName: 'deal', options: [{ label: 'Closed won', value: 'closedwon' }] },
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
  it('lists owners by name for owner properties, storing their ID', async () => {
    const { listProperties } = await import('../lib/integrations/hubspot/properties');
    const props = await listProperties('t1', 'deal');
    expect(props.find(p => p.name === 'hubspot_owner_id')!.options).toEqual([{ value: '501', label: 'Alma S' }, { value: '502', label: 'Sam Reed' }]);
    expect(props.find(p => p.name === 'dealstage')!.options).toEqual([{ label: 'Closed won', value: 'closedwon' }]);
  });
});

import { describe, it, expect } from 'vitest';
import { privateAddress } from '../lib/integrations/smtp/connection';

describe('SMTP server address safety', () => {
  it('refuses private, internal and special addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.10', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1',
      '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:169.254.169.254']) expect(privateAddress(ip), ip).toBe(true);
  });
  it('allows ordinary public mail servers', () => {
    for (const ip of ['185.42.105.10', '217.160.0.1', '8.8.8.8', '172.32.0.1', '2a00:1450:4001::1']) expect(privateAddress(ip), ip).toBe(false);
  });
});

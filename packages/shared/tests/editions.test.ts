import { describe, expect, it } from 'vitest';
import {
  EDITIONS,
  generateLicenseKey,
  hasEditionFeature,
  validateLicenseKey,
} from '../src/licensing/editions.js';

describe('3-Version Edition & License Engine', () => {
  it('enforces feature boundaries across STARTER, PRO, and ENTERPRISE', () => {
    expect(hasEditionFeature('STARTER', 'pos_basic')).toBe(true);
    expect(hasEditionFeature('STARTER', 'installments')).toBe(false);
    expect(hasEditionFeature('STARTER', 'serial_imei')).toBe(false);

    expect(hasEditionFeature('PRO', 'installments')).toBe(true);
    expect(hasEditionFeature('PRO', 'serial_imei')).toBe(true);
    expect(hasEditionFeature('PRO', 'multi_branch')).toBe(false);
    expect(hasEditionFeature('PRO', 'multi_tier_pricing')).toBe(false);

    expect(hasEditionFeature('ENTERPRISE', 'multi_branch')).toBe(true);
    expect(hasEditionFeature('ENTERPRISE', 'audit_logs')).toBe(true);
    expect(EDITIONS.ENTERPRISE.maxWarehouses).toBeGreaterThan(100);
  });

  it('generates and validates checksummed license keys per edition', () => {
    const strKey = generateLicenseKey('STARTER', 'SHOP1');
    const proKey = generateLicenseKey('PRO', 'SHOP1');
    const entKey = generateLicenseKey('ENTERPRISE', 'CORP9');

    expect(validateLicenseKey(strKey)).toBe('STARTER');
    expect(validateLicenseKey(proKey)).toBe('PRO');
    expect(validateLicenseKey(entKey)).toBe('ENTERPRISE');
    expect(validateLicenseKey('EASY-PRO-SHOP1-0000')).toBeNull();
  });
});

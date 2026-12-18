export type AppEdition = 'STARTER' | 'PRO' | 'ENTERPRISE';

export type EditionFeatureKey =
  | 'pos_basic'
  | 'inventory_basic'
  | 'algerian_invoicing'
  | 'excel_io'
  | 'purchases_wac'
  | 'serial_imei'
  | 'expiry_lots'
  | 'installments'
  | 'restaurant_tables'
  | 'visual_designer'
  | 'desktop_offline_db'
  | 'multi_tier_pricing'
  | 'multi_branch'
  | 'audit_logs'
  | 'desktop_sync';

export type LicenseBillingModel = 'LIFETIME';

export interface EditionDefinition {
  id: AppEdition;
  code: 'STR' | 'PRO' | 'ENT';
  nameEn: string;
  nameFr: string;
  nameAr: string;
  billingModel: LicenseBillingModel;
  priceDzd: number;
  maxWarehouses: number;
  maxUsers: number;
  features: Record<EditionFeatureKey, boolean>;
}

export const EDITIONS: Record<AppEdition, EditionDefinition> = {
  STARTER: {
    id: 'STARTER',
    code: 'STR',
    nameEn: 'Easy Starter',
    nameFr: 'Easy Starter',
    nameAr: 'إيزي — البداية (Starter)',
    billingModel: 'LIFETIME',
    priceDzd: 29000,
    maxWarehouses: 1,
    maxUsers: 2,
    features: {
      pos_basic: true,
      inventory_basic: true,
      algerian_invoicing: true,
      excel_io: true,
      purchases_wac: false,
      serial_imei: false,
      expiry_lots: false,
      installments: false,
      restaurant_tables: false,
      visual_designer: false,
      desktop_offline_db: false,
      multi_tier_pricing: false,
      multi_branch: false,
      audit_logs: false,
      desktop_sync: false,
    },
  },
  PRO: {
    id: 'PRO',
    code: 'PRO',
    nameEn: 'Easy Pro (PC + Web)',
    nameFr: 'Easy Pro (PC + Web)',
    nameAr: 'إيزي برو (PC + Web)',
    billingModel: 'LIFETIME',
    priceDzd: 49000,
    maxWarehouses: 2,
    maxUsers: 5,
    features: {
      pos_basic: true,
      inventory_basic: true,
      algerian_invoicing: true,
      excel_io: true,
      purchases_wac: true,
      serial_imei: true,
      expiry_lots: true,
      installments: true,
      restaurant_tables: true,
      visual_designer: true,
      desktop_offline_db: true,
      multi_tier_pricing: false,
      multi_branch: false,
      audit_logs: false,
      desktop_sync: false,
    },
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    code: 'ENT',
    nameEn: 'Easy Multi-Branch',
    nameFr: 'Easy Multi-Dépôts',
    nameAr: 'إيزي للشركات والفروع',
    billingModel: 'LIFETIME',
    priceDzd: 98000,
    maxWarehouses: 999,
    maxUsers: 999,
    features: {
      pos_basic: true,
      inventory_basic: true,
      algerian_invoicing: true,
      excel_io: true,
      purchases_wac: true,
      serial_imei: true,
      expiry_lots: true,
      installments: true,
      restaurant_tables: true,
      visual_designer: true,
      desktop_offline_db: true,
      multi_tier_pricing: true,
      multi_branch: true,
      audit_logs: true,
      desktop_sync: true,
    },
  },
};

export interface LicenseState {
  edition: AppEdition;
  licenseKey: string;
  activatedAt: string;
  definition: EditionDefinition;
}

export function hasEditionFeature(edition: AppEdition, feature: EditionFeatureKey): boolean {
  return EDITIONS[edition].features[feature];
}

function computeChecksum(prefix: string, body: string): string {
  let acc = 0;
  const raw = `${prefix}:${body}:EASY-DZ-2026`;
  for (let i = 0; i < raw.length; i++) {
    acc = (acc * 31 + raw.charCodeAt(i)) % 9973;
  }
  return String(acc).padStart(4, '0');
}

export function generateLicenseKey(edition: AppEdition, tenantSeed = 'DZ01'): string {
  const code = EDITIONS[edition].code;
  const cleanSeed = tenantSeed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'DZ01';
  const checksum = computeChecksum(code, cleanSeed);
  return `EASY-${code}-${cleanSeed}-${checksum}`;
}

import { verifyLicenseKey } from './license.js';

export function validateLicenseKey(key: string): AppEdition | null {
  const trimmed = key.trim().toUpperCase();
  if (trimmed.startsWith('PF2-')) {
    const res = verifyLicenseKey(trimmed, { expectedApp: 'EASY_STOCK' });
    return res.valid && res.edition ? res.edition : null;
  }

  const match = /^EASY-(STR|PRO|ENT)-([A-Z0-9]{2,6})-(\d{4})$/.exec(trimmed);
  if (!match) return null;

  const [, code, seed, checksum] = match;
  if (computeChecksum(code, seed) !== checksum) return null;

  if (code === 'STR') return 'STARTER';
  if (code === 'PRO') return 'PRO';
  return 'ENTERPRISE';
}

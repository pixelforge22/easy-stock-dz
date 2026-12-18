import { AppEdition } from './editions.js';
import { LicenseApp } from './license.js';
import { StationMode } from '../types/permissions.js';

/**
 * Ed25519 Public Key (SPKI DER base64) used by Easy Stock Desktop to verify
 * server-issued activation leases. The corresponding private key lives ONLY
 * on Ayoub's License Server / Generator and is NEVER shipped in client builds.
 */
export const DEFAULT_ONLINE_LICENSE_PUBLIC_KEY_B64 =
  'MCowBQYDK2VwAyEAwVT9/gKWVJVabOVWN0emqQCtNJWDMXCZN+DmnOgOlA0=';

export type OnlineLicenseErrorCode =
  | 'LICENSE_NOT_FOUND'
  | 'LICENSE_ALREADY_USED'
  | 'LICENSE_REVOKED'
  | 'LICENSE_EXPIRED'
  | 'LICENSE_APP_MISMATCH'
  | 'LICENSE_HWID_MISMATCH'
  | 'LICENSE_INVALID_FORMAT'
  | 'LICENSE_SERVER_UNAVAILABLE'
  | 'LICENSE_TAMPER_DETECTED'
  | 'CLOCK_ROLLBACK_DETECTED';

export interface LicenseModules {
  wholesale: boolean;
  installments: boolean;
  invoiceDesigner: boolean;
  barcodeAudit: boolean;
  ownerMonitor: boolean;
}

export interface LicenseFeatures {
  lockedHwid: string | null;
  allowMultiUser: boolean;
  maxEmployees: number;
  requireOwnerSetup: boolean;
  allowLanHost: boolean;
  maxLanStations: number;
  allowedLanModes: StationMode[];
  modules: LicenseModules;
}

export const ALL_STATION_MODES: StationMode[] = ['CASHIER_ONLY', 'STOCK_ONLY', 'FULL'];

export function defaultLicenseFeaturesForEdition(edition: AppEdition = 'PRO'): LicenseFeatures {
  if (edition === 'STARTER') {
    return {
      lockedHwid: null,
      allowMultiUser: false,
      maxEmployees: 1,
      requireOwnerSetup: true,
      allowLanHost: false,
      maxLanStations: 0,
      allowedLanModes: ['CASHIER_ONLY'],
      modules: {
        wholesale: false,
        installments: false,
        invoiceDesigner: false,
        barcodeAudit: false,
        ownerMonitor: false,
      },
    };
  }
  if (edition === 'ENTERPRISE') {
    return {
      lockedHwid: null,
      allowMultiUser: true,
      maxEmployees: 50,
      requireOwnerSetup: true,
      allowLanHost: true,
      maxLanStations: 10,
      allowedLanModes: ['CASHIER_ONLY', 'STOCK_ONLY', 'FULL'],
      modules: {
        wholesale: true,
        installments: true,
        invoiceDesigner: true,
        barcodeAudit: true,
        ownerMonitor: true,
      },
    };
  }
  // PRO
  return {
    lockedHwid: null,
    allowMultiUser: true,
    maxEmployees: 10,
    requireOwnerSetup: true,
    allowLanHost: true,
    maxLanStations: 3,
    allowedLanModes: ['CASHIER_ONLY', 'STOCK_ONLY', 'FULL'],
    modules: {
      wholesale: true,
      installments: true,
      invoiceDesigner: true,
      barcodeAudit: true,
      ownerMonitor: true,
    },
  };
}

export function normalizeLicenseFeatures(
  raw: unknown,
  edition: AppEdition = 'PRO',
): LicenseFeatures {
  const base = defaultLicenseFeaturesForEdition(edition);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const rawModules = (obj.modules && typeof obj.modules === 'object'
    ? obj.modules
    : {}) as Record<string, unknown>;

  const lockedHwid =
    typeof obj.lockedHwid === 'string' && obj.lockedHwid.trim().length > 0
      ? obj.lockedHwid.trim().toUpperCase()
      : null;

  const allowMultiUser =
    typeof obj.allowMultiUser === 'boolean' ? obj.allowMultiUser : base.allowMultiUser;

  const parsedMaxEmp = Number(obj.maxEmployees);
  const maxEmployees = Number.isFinite(parsedMaxEmp)
    ? Math.min(Math.max(Math.floor(parsedMaxEmp), 1), 500)
    : base.maxEmployees;

  const requireOwnerSetup =
    typeof obj.requireOwnerSetup === 'boolean' ? obj.requireOwnerSetup : base.requireOwnerSetup;

  const allowLanHost =
    typeof obj.allowLanHost === 'boolean' ? obj.allowLanHost : base.allowLanHost;

  const parsedMaxLan = Number(obj.maxLanStations);
  const maxLanStations = Number.isFinite(parsedMaxLan)
    ? Math.min(Math.max(Math.floor(parsedMaxLan), 0), 100)
    : base.maxLanStations;

  const rawModes = Array.isArray(obj.allowedLanModes)
    ? obj.allowedLanModes.filter(
        (m): m is StationMode => m === 'CASHIER_ONLY' || m === 'STOCK_ONLY' || m === 'FULL',
      )
    : base.allowedLanModes;
  const uniqueModes = Array.from(new Set(rawModes)).sort();
  const allowedLanModes: StationMode[] =
    uniqueModes.length > 0 ? uniqueModes : [...base.allowedLanModes];

  const modules: LicenseModules = {
    wholesale:
      typeof rawModules.wholesale === 'boolean' ? rawModules.wholesale : base.modules.wholesale,
    installments:
      typeof rawModules.installments === 'boolean'
        ? rawModules.installments
        : base.modules.installments,
    invoiceDesigner:
      typeof rawModules.invoiceDesigner === 'boolean'
        ? rawModules.invoiceDesigner
        : base.modules.invoiceDesigner,
    barcodeAudit:
      typeof rawModules.barcodeAudit === 'boolean'
        ? rawModules.barcodeAudit
        : base.modules.barcodeAudit,
    ownerMonitor:
      typeof rawModules.ownerMonitor === 'boolean'
        ? rawModules.ownerMonitor
        : base.modules.ownerMonitor,
  };

  return {
    lockedHwid,
    allowMultiUser,
    maxEmployees,
    requireOwnerSetup,
    allowLanHost,
    maxLanStations,
    allowedLanModes,
    modules,
  };
}

/**
 * Deterministic canonical JSON string for signing LicenseFeatures inside Ed25519 lease.
 */
export function canonicalFeaturesString(features: LicenseFeatures): string {
  const f = normalizeLicenseFeatures(features, 'PRO');
  return JSON.stringify({
    lockedHwid: f.lockedHwid ?? '',
    allowMultiUser: f.allowMultiUser,
    maxEmployees: f.maxEmployees,
    requireOwnerSetup: f.requireOwnerSetup,
    allowLanHost: f.allowLanHost,
    maxLanStations: f.maxLanStations,
    allowedLanModes: [...f.allowedLanModes].sort(),
    modules: {
      wholesale: f.modules.wholesale,
      installments: f.modules.installments,
      invoiceDesigner: f.modules.invoiceDesigner,
      barcodeAudit: f.modules.barcodeAudit,
      ownerMonitor: f.modules.ownerMonitor,
    },
  });
}

export interface OnlineLicenseLeasePayload {
  version: 3;
  keyHash: string;
  keyPrefix: string;
  app: LicenseApp;
  edition: AppEdition;
  tenantName: string;
  maxDevices: number;
  boundDevices: number;
  hwid: string;
  issuedAt: string;
  leaseExpiresAt: string;
  licenseExpiresAt: string | null;
  nonce: string;
  features: LicenseFeatures;
}

export interface OnlineLicenseLease extends OnlineLicenseLeasePayload {
  /** Base64 Ed25519 signature computed by the License Server over canonicalLeaseMessage(payload) */
  signature: string;
}

export interface OnlineActivationResponse {
  ok: boolean;
  code?: OnlineLicenseErrorCode;
  error?: string;
  /** When true, the client must immediately wipe any local lease and terminate the process */
  terminate?: boolean;
  lease?: OnlineLicenseLease;
}

export interface IssuedLicenseSummary {
  keyHash: string;
  keyPrefix: string;
  app: LicenseApp;
  edition: AppEdition;
  tenantName: string;
  maxDevices: number;
  boundDevices: number;
  expiresAt: string | null;
  status: 'ACTIVE' | 'REVOKED';
  notes: string;
  createdAt: string;
  features: LicenseFeatures;
}

export interface LicenseDeviceBinding {
  keyHash: string;
  hwid: string;
  machineName: string;
  macAddress: string | null;
  firstActivatedAt: string;
  lastSeenAt: string;
}

/**
 * Canonical deterministic message signed by Ed25519 private key on the server
 * and verified with Ed25519 public key on the client.
 */
export function canonicalLeaseMessage(p: OnlineLicenseLeasePayload): string {
  return [
    'PF3-LEASE',
    String(p.version),
    p.keyHash.toLowerCase(),
    p.keyPrefix.toUpperCase(),
    p.app,
    p.edition,
    p.tenantName,
    String(p.maxDevices),
    String(p.boundDevices),
    p.hwid.toUpperCase(),
    p.issuedAt,
    p.leaseExpiresAt,
    p.licenseExpiresAt ?? 'LIFETIME',
    p.nonce,
    canonicalFeaturesString(p.features ?? defaultLicenseFeaturesForEdition(p.edition)),
  ].join('|');
}

/**
 * Validates the syntactic shape of an online v3 license key:
 * PF3-<ES|QS>-<STR|PRO|ENT>-D<1..99>-<12 ALNUM>-<4 HEX>
 */
export function parseOnlineLicenseKeyFormat(rawKey: string): {
  validFormat: boolean;
  app?: LicenseApp;
  edition?: AppEdition;
  maxDevices?: number;
  normalized?: string;
} {
  const normalized = rawKey.trim().toUpperCase();
  const match =
    /^PF3-(ES|QS)-(STR|PRO|ENT)-D(\d{1,3})-([A-Z0-9]{12})-([A-F0-9]{4})$/.exec(normalized);
  if (!match) {
    return { validFormat: false };
  }
  const [, appCode, edCode, maxDevStr] = match;
  const maxDevices = Number.parseInt(maxDevStr, 10);
  if (!Number.isFinite(maxDevices) || maxDevices < 1 || maxDevices > 999) {
    return { validFormat: false };
  }
  return {
    validFormat: true,
    app: appCode === 'ES' ? 'EASY_STOCK' : 'QUICK_STOCK',
    edition: edCode === 'STR' ? 'STARTER' : edCode === 'PRO' ? 'PRO' : 'ENTERPRISE',
    maxDevices,
    normalized,
  };
}

export function maskLicenseKey(rawKey: string): string {
  const norm = rawKey.trim().toUpperCase();
  if (norm.length <= 14) return norm;
  return `${norm.slice(0, 14)}••••-${norm.slice(-4)}`;
}

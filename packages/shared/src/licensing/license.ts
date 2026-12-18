import { AppEdition, EDITIONS, EditionDefinition, EditionFeatureKey } from './editions.js';

export type LicenseApp = 'EASY_STOCK' | 'QUICK_STOCK';

export const APP_CODES: Record<LicenseApp, 'ES' | 'QS'> = {
  EASY_STOCK: 'ES',
  QUICK_STOCK: 'QS',
};

export const APP_LABELS: Record<LicenseApp, { name: string; domain: string }> = {
  EASY_STOCK: {
    name: 'Easy Stock',
    domain: 'General Commerce, Groceries, Warehouses & Algerian Invoicing',
  },
  QUICK_STOCK: {
    name: 'Quick Stock',
    domain: 'Tech & Informatic Accessories, Serial/IMEI Tracking & Warranty POS',
  },
};

export const QUICK_EDITIONS: Record<AppEdition, EditionDefinition> = {
  STARTER: {
    id: 'STARTER',
    code: 'STR',
    nameEn: 'Quick Starter',
    nameFr: 'Quick Starter',
    nameAr: 'كويك ستوك — البداية (Starter)',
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
      serial_imei: true,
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
    nameEn: 'Quick Pro (PC + Web)',
    nameFr: 'Quick Pro (PC + Web)',
    nameAr: 'كويك ستوك برو (PC + Web)',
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
    nameEn: 'Quick Multi-Branch',
    nameFr: 'Quick Multi-Dépôts',
    nameAr: 'كويك ستوك للشركات والفروع',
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

export function getAppEditionDefinition(app: LicenseApp, edition: AppEdition): EditionDefinition {
  return app === 'QUICK_STOCK' ? QUICK_EDITIONS[edition] : EDITIONS[edition];
}

export function hasAppEditionFeature(
  app: LicenseApp,
  edition: AppEdition,
  feature: EditionFeatureKey,
): boolean {
  return getAppEditionDefinition(app, edition).features[feature];
}

// ---------------------------------------------------------------------------
// Pure-TypeScript SHA-256 & HMAC-SHA256 (works identically in Node & Browser)
// ---------------------------------------------------------------------------

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

export function sha256Bytes(message: Uint8Array): Uint8Array {
  const bitLen = message.length * 8;
  const paddedLen = Math.ceil((message.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(message);
  padded[message.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

export function hmacSha256Hex(secret: string, message: string): string {
  const blockSize = 64;
  let keyBytes = utf8ToBytes(secret);
  if (keyBytes.length > blockSize) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(keyBytes);

  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = paddedKey[i] ^ 0x5c;
    iKeyPad[i] = paddedKey[i] ^ 0x36;
  }

  const msgBytes = utf8ToBytes(message);
  const inner = new Uint8Array(blockSize + msgBytes.length);
  inner.set(iKeyPad);
  inner.set(msgBytes, blockSize);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(blockSize + innerHash.length);
  outer.set(oKeyPad);
  outer.set(innerHash, blockSize);
  const finalHash = sha256Bytes(outer);

  return Array.from(finalHash)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// ---------------------------------------------------------------------------
// License v2 Format: PF2-<APP>-<ED>-<TENANT>-<EXP>-<MACH>-<SIG12>
// ---------------------------------------------------------------------------

export const DEFAULT_LICENSE_SECRET = 'PIXELFORGE-DZ-OFFLINE-SIGNING-2026-V2';

export interface GenerateLicenseOptions {
  app?: LicenseApp;
  edition: AppEdition;
  tenantSeed?: string;
  /** ISO date YYYY-MM-DD, or null / 'LIFETIME' for lifetime license */
  expiresAt?: string | null;
  /** Optional raw machine fingerprint/ID. Omit or pass 'ANY' for unbound license. */
  machineId?: string | null;
  /** Optional custom signing secret (defaults to Pixel Forge offline secret). */
  secret?: string;
}

export interface VerifyLicenseOptions {
  /** Expected app; if provided, keys for another app fail verification. */
  expectedApp?: LicenseApp;
  /** Current machine fingerprint/ID to check against machine-bound keys. */
  machineId?: string | null;
  /** Reference date (ISO YYYY-MM-DD or Date) for expiry check; defaults to today UTC. */
  now?: Date | string;
  /** Optional custom signing secret (defaults to Pixel Forge offline secret). */
  secret?: string;
}

export interface LicenseVerificationResult {
  valid: boolean;
  format: 'v1' | 'v2' | 'invalid';
  app?: LicenseApp;
  edition?: AppEdition;
  tenantSeed?: string;
  expiresAt?: string | null;
  isLifetime?: boolean;
  isExpired?: boolean;
  machineCode?: string | null;
  machineMatch?: boolean;
  reason?: string;
}

export interface LicenseCertificate {
  version: 2;
  app: LicenseApp;
  appName: string;
  edition: AppEdition;
  editionName: string;
  tenantSeed: string;
  tenantName?: string;
  issuedAt: string;
  expiresAt: string | null;
  isLifetime: boolean;
  machineCode: string | null;
  maxWarehouses: number;
  maxUsers: number;
  features: Record<EditionFeatureKey, boolean>;
  licenseKey: string;
  certificateSignature: string;
}

export function sanitizeTenantSeed(seed = 'DZ01'): string {
  const cleaned = seed.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  return cleaned.length >= 2 ? cleaned : 'DZ01';
}

/**
 * Normalizes any raw machine identifier (hostname/MAC/UUID/hardware serial) into
 * an 8-character uppercase alphanumeric code suitable for compact license keys.
 */
export function normalizeMachineId(machineId?: string | null): string | null {
  if (!machineId) return null;
  const trimmed = machineId.trim().toUpperCase();
  if (!trimmed || trimmed === 'ANY' || trimmed === '*') return null;

  // If already an 8-char alphanumeric machine code, keep it canonical
  if (/^[A-F0-9]{8}$/.test(trimmed)) {
    return trimmed;
  }
  // Hash arbitrary hardware string to 8-char uppercase hex
  const digest = hmacSha256Hex('PF2-MACHINE-FP', trimmed);
  return digest.slice(0, 8);
}

function encodeExpiry(expiresAt?: string | null): { code: string; iso: string | null } {
  if (!expiresAt || expiresAt.trim().toUpperCase() === 'LIFETIME' || expiresAt.trim().toUpperCase() === 'LIFE') {
    return { code: 'LIFE', iso: null };
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresAt.trim());
  if (!match) {
    throw new Error(`Invalid expiresAt date "${expiresAt}". Expected YYYY-MM-DD or null/LIFETIME.`);
  }
  const [, yyyy, mm, dd] = match;
  const parsed = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== Number(yyyy) ||
    parsed.getUTCMonth() + 1 !== Number(mm) ||
    parsed.getUTCDate() !== Number(dd)
  ) {
    throw new Error(`Invalid calendar date "${expiresAt}".`);
  }
  return { code: `${yyyy}${mm}${dd}`, iso: `${yyyy}-${mm}-${dd}` };
}

function decodeExpiryCode(code: string): string | null | undefined {
  if (code === 'LIFE') return null;
  const match = /^(\d{4})(\d{2})(\d{2})$/.exec(code);
  if (!match) return undefined;
  const [, yyyy, mm, dd] = match;
  const iso = `${yyyy}-${mm}-${dd}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== Number(yyyy) ||
    parsed.getUTCMonth() + 1 !== Number(mm) ||
    parsed.getUTCDate() !== Number(dd)
  ) {
    return undefined;
  }
  return iso;
}

function toUtcDateString(now?: Date | string): string {
  if (!now) return new Date().toISOString().slice(0, 10);
  if (typeof now === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(now.trim());
    if (match) return match[1];
  }
  const d = typeof now === 'string' ? new Date(now) : now;
  return d.toISOString().slice(0, 10);
}

function computeV1Checksum(prefix: string, body: string): string {
  let acc = 0;
  const raw = `${prefix}:${body}:EASY-DZ-2026`;
  for (let i = 0; i < raw.length; i++) {
    acc = (acc * 31 + raw.charCodeAt(i)) % 9973;
  }
  return String(acc).padStart(4, '0');
}

export function generateSignedLicenseKey(options: GenerateLicenseOptions): string {
  const app: LicenseApp = options.app ?? 'EASY_STOCK';
  const appCode = APP_CODES[app];
  const edCode = EDITIONS[options.edition].code;
  const tenant = sanitizeTenantSeed(options.tenantSeed);
  const { code: expCode } = encodeExpiry(options.expiresAt);
  const machineCode = normalizeMachineId(options.machineId) ?? 'ANY';
  const secret = options.secret ?? DEFAULT_LICENSE_SECRET;

  const payload = `PF2:${appCode}:${edCode}:${tenant}:${expCode}:${machineCode}`;
  const sig = hmacSha256Hex(secret, payload).slice(0, 12);

  return `PF2-${appCode}-${edCode}-${tenant}-${expCode}-${machineCode}-${sig}`;
}

export function verifyLicenseKey(
  rawKey: string,
  options: VerifyLicenseOptions = {},
): LicenseVerificationResult {
  const trimmed = rawKey.trim().toUpperCase();
  if (!trimmed) {
    return { valid: false, format: 'invalid', reason: 'Empty license key' };
  }

  // Check v2 signed format first: PF2-<APP>-<ED>-<TENANT>-<EXP>-<MACH>-<SIG12>
  const v2Match =
    /^PF2-(ES|QS)-(STR|PRO|ENT)-([A-Z0-9]{2,10})-(LIFE|\d{8})-(ANY|[A-F0-9]{8})-([A-F0-9]{12})$/.exec(
      trimmed,
    );

  if (v2Match) {
    const [, appCode, edCode, tenant, expCode, machCode, sig] = v2Match;
    const app: LicenseApp = appCode === 'ES' ? 'EASY_STOCK' : 'QUICK_STOCK';
    const edition: AppEdition =
      edCode === 'STR' ? 'STARTER' : edCode === 'PRO' ? 'PRO' : 'ENTERPRISE';

    const secret = options.secret ?? DEFAULT_LICENSE_SECRET;
    const payload = `PF2:${appCode}:${edCode}:${tenant}:${expCode}:${machCode}`;
    const expectedSig = hmacSha256Hex(secret, payload).slice(0, 12);

    if (!constantTimeEqual(sig, expectedSig)) {
      return {
        valid: false,
        format: 'v2',
        app,
        edition,
        tenantSeed: tenant,
        reason: 'Invalid offline signature',
      };
    }

    const expiresAt = decodeExpiryCode(expCode);
    if (expiresAt === undefined) {
      return {
        valid: false,
        format: 'v2',
        app,
        edition,
        tenantSeed: tenant,
        reason: 'Malformed expiration date',
      };
    }

    if (options.expectedApp && options.expectedApp !== app) {
      return {
        valid: false,
        format: 'v2',
        app,
        edition,
        tenantSeed: tenant,
        expiresAt,
        isLifetime: expiresAt === null,
        reason: `License key is for ${APP_LABELS[app].name}, not ${APP_LABELS[options.expectedApp].name}`,
      };
    }

    const today = toUtcDateString(options.now);
    const isExpired = expiresAt !== null && expiresAt < today;
    if (isExpired) {
      return {
        valid: false,
        format: 'v2',
        app,
        edition,
        tenantSeed: tenant,
        expiresAt,
        isLifetime: false,
        isExpired: true,
        machineCode: machCode === 'ANY' ? null : machCode,
        reason: `License expired on ${expiresAt}`,
      };
    }

    const boundMachine = machCode === 'ANY' ? null : machCode;
    if (boundMachine !== null) {
      const currentMachine = normalizeMachineId(options.machineId);
      const machineMatch = currentMachine !== null && constantTimeEqual(boundMachine, currentMachine);
      if (!machineMatch) {
        return {
          valid: false,
          format: 'v2',
          app,
          edition,
          tenantSeed: tenant,
          expiresAt,
          isLifetime: expiresAt === null,
          isExpired: false,
          machineCode: boundMachine,
          machineMatch: false,
          reason: currentMachine
            ? `Machine mismatch: key is bound to ${boundMachine}, current machine is ${currentMachine}`
            : `License is bound to machine ${boundMachine}; no machine ID provided`,
        };
      }
    }

    return {
      valid: true,
      format: 'v2',
      app,
      edition,
      tenantSeed: tenant,
      expiresAt,
      isLifetime: expiresAt === null,
      isExpired: false,
      machineCode: boundMachine,
      machineMatch: true,
    };
  }

  // Fallback: legacy v1 format EASY-(STR|PRO|ENT)-(SEED)-(4-digit-checksum)
  const v1Match = /^EASY-(STR|PRO|ENT)-([A-Z0-9]{2,6})-(\d{4})$/.exec(trimmed);
  if (v1Match) {
    const [, code, seed, checksum] = v1Match;
    if (computeV1Checksum(code, seed) !== checksum) {
      return { valid: false, format: 'v1', app: 'EASY_STOCK', reason: 'Invalid v1 checksum' };
    }
    const edition: AppEdition =
      code === 'STR' ? 'STARTER' : code === 'PRO' ? 'PRO' : 'ENTERPRISE';

    if (options.expectedApp && options.expectedApp !== 'EASY_STOCK') {
      return {
        valid: false,
        format: 'v1',
        app: 'EASY_STOCK',
        edition,
        tenantSeed: seed,
        reason: `Legacy v1 key is for Easy Stock, not ${APP_LABELS[options.expectedApp].name}`,
      };
    }

    return {
      valid: true,
      format: 'v1',
      app: 'EASY_STOCK',
      edition,
      tenantSeed: seed,
      expiresAt: null,
      isLifetime: true,
      isExpired: false,
      machineCode: null,
      machineMatch: true,
    };
  }

  return { valid: false, format: 'invalid', reason: 'Unrecognized license key format' };
}

export function generateLicenseCertificate(
  options: GenerateLicenseOptions & { tenantName?: string; issuedAt?: string },
): LicenseCertificate {
  const app: LicenseApp = options.app ?? 'EASY_STOCK';
  const def = getAppEditionDefinition(app, options.edition);
  const licenseKey = generateSignedLicenseKey(options);
  const verified = verifyLicenseKey(licenseKey, {
    secret: options.secret,
    machineId: options.machineId,
  });

  const issuedAt = options.issuedAt ?? new Date().toISOString();
  const secret = options.secret ?? DEFAULT_LICENSE_SECRET;
  const certPayload = `${licenseKey}|${issuedAt}|${options.tenantName ?? ''}`;
  const certificateSignature = hmacSha256Hex(secret, certPayload);

  return {
    version: 2,
    app,
    appName: APP_LABELS[app].name,
    edition: options.edition,
    editionName: def.nameEn,
    tenantSeed: verified.tenantSeed ?? sanitizeTenantSeed(options.tenantSeed),
    ...(options.tenantName ? { tenantName: options.tenantName } : {}),
    issuedAt,
    expiresAt: verified.expiresAt ?? null,
    isLifetime: verified.isLifetime ?? true,
    machineCode: verified.machineCode ?? null,
    maxWarehouses: def.maxWarehouses,
    maxUsers: def.maxUsers,
    features: def.features,
    licenseKey,
    certificateSignature,
  };
}

export function verifyLicenseCertificate(
  cert: LicenseCertificate,
  options: VerifyLicenseOptions = {},
): LicenseVerificationResult {
  const secret = options.secret ?? DEFAULT_LICENSE_SECRET;
  const certPayload = `${cert.licenseKey}|${cert.issuedAt}|${cert.tenantName ?? ''}`;
  const expectedCertSig = hmacSha256Hex(secret, certPayload);

  if (!constantTimeEqual(cert.certificateSignature.toUpperCase(), expectedCertSig)) {
    return {
      valid: false,
      format: 'v2',
      app: cert.app,
      edition: cert.edition,
      reason: 'Certificate signature mismatch',
    };
  }

  return verifyLicenseKey(cert.licenseKey, options);
}

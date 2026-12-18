import {
  APP_CODES,
  AppEdition,
  canonicalLeaseMessage,
  EDITIONS,
  IssuedLicenseSummary,
  LicenseApp,
  LicenseDeviceBinding,
  LicenseFeatures,
  maskLicenseKey,
  normalizeLicenseFeatures,
  OnlineActivationResponse,
  OnlineLicenseLease,
  OnlineLicenseLeasePayload,
  parseOnlineLicenseKeyFormat,
} from '@sahl/shared';
import { SqliteConnection } from '@sahl/db';
import { neon } from '@neondatabase/serverless';
import {
  createHash,
  createPrivateKey,
  KeyObject,
  randomBytes,
  randomUUID,
  sign as cryptoSign,
} from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface LicenseActivationRecord {
  keyHash: string;
  edition: string;
  machineCode: string;
  macAddress: string | null;
  tenantSeed: string | null;
  activatedAt: string;
}

export interface RedeemLicenseInput {
  licenseKey: string;
  machineCode: string;
  macAddress?: string | null;
  edition?: string;
  tenantSeed?: string | null;
}

export interface RedeemLicenseResult {
  ok: boolean;
  status: 'activated' | 'already_activated_same_machine' | 'rejected_different_machine';
  error?: string;
  record?: LicenseActivationRecord;
}

export interface GenerateOnlineLicenseInput {
  app?: LicenseApp;
  edition: AppEdition;
  tenantName: string;
  maxDevices?: number;
  expiresAt?: string | null;
  notes?: string;
  features?: Partial<LicenseFeatures>;
}

export interface LicenseAuditEntry {
  id: string;
  keyHash: string;
  hwid: string;
  eventType: string;
  details: string;
  createdAt: string;
}

const LEASE_GRACE_DAYS = 7;
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let neonSchemaReady = false;
let cachedPrivateKey: KeyObject | null = null;

function hashKey(key: string): string {
  return createHash('sha256').update(key.trim().toUpperCase()).digest('hex');
}

function getNeonSql() {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (!dbUrl) return null;
  return neon(dbUrl);
}

function loadSigningPrivateKey(): KeyObject {
  if (cachedPrivateKey) return cachedPrivateKey;

  const envPem = process.env.LICENSE_PRIVATE_KEY_PEM?.trim();
  if (envPem) {
    const decoded = envPem.includes('BEGIN PRIVATE KEY')
      ? envPem
      : Buffer.from(envPem, 'base64').toString('utf8');
    cachedPrivateKey = createPrivateKey(decoded);
    return cachedPrivateKey;
  }

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(__dirname, '../../../scripts/license-generator/.license-private.pem'),
    path.resolve(process.cwd(), 'scripts/license-generator/.license-private.pem'),
  ];
  for (const file of candidates) {
    if (existsSync(file)) {
      cachedPrivateKey = createPrivateKey(readFileSync(file, 'utf8'));
      return cachedPrivateKey;
    }
  }
  throw new Error(
    'Ed25519 LICENSE_PRIVATE_KEY_PEM is not configured and .license-private.pem was not found.',
  );
}

function signLease(payload: OnlineLicenseLeasePayload): OnlineLicenseLease {
  const privateKey = loadSigningPrivateKey();
  const message = canonicalLeaseMessage(payload);
  const sigBuf = cryptoSign(null, Buffer.from(message, 'utf8'), privateKey);
  return {
    ...payload,
    signature: sigBuf.toString('base64'),
  };
}

function generateRandomKeyString(app: LicenseApp, edition: AppEdition, maxDevices: number): string {
  const appCode = APP_CODES[app];
  const edCode = EDITIONS[edition].code;
  const bytes = randomBytes(12);
  let rand = '';
  for (let i = 0; i < 12; i++) {
    rand += ALNUM[bytes[i] % ALNUM.length];
  }
  const body = `PF3-${appCode}-${edCode}-D${maxDevices}-${rand}`;
  const chk = createHash('sha256').update(body).digest('hex').slice(0, 4).toUpperCase();
  return `${body}-${chk}`;
}

async function ensureNeonLicenseTables(sql: ReturnType<typeof neon<false, false>>): Promise<void> {
  if (neonSchemaReady) return;
  await sql`
    CREATE TABLE IF NOT EXISTS license_activations (
      key_hash TEXT PRIMARY KEY,
      edition TEXT NOT NULL DEFAULT 'UNKNOWN',
      machine_code TEXT NOT NULL,
      mac_address TEXT,
      tenant_seed TEXT,
      activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS issued_licenses (
      key_hash TEXT PRIMARY KEY,
      key_prefix TEXT NOT NULL,
      app TEXT NOT NULL DEFAULT 'EASY_STOCK',
      edition TEXT NOT NULL DEFAULT 'PRO',
      tenant_name TEXT NOT NULL DEFAULT '',
      max_devices INTEGER NOT NULL DEFAULT 1,
      expires_at TIMESTAMPTZ,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`
    ALTER TABLE issued_licenses
    ADD COLUMN IF NOT EXISTS features_json TEXT NOT NULL DEFAULT '{}'
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS license_device_bindings (
      key_hash TEXT NOT NULL REFERENCES issued_licenses(key_hash) ON DELETE CASCADE,
      hwid TEXT NOT NULL,
      machine_name TEXT NOT NULL DEFAULT '',
      mac_address TEXT,
      ip_address TEXT,
      first_activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (key_hash, hwid)
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS license_audit_log (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL,
      hwid TEXT NOT NULL,
      event_type TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  neonSchemaReady = true;
}

function ensureSqliteLicenseTables(db: SqliteConnection): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS issued_licenses (
      key_hash TEXT PRIMARY KEY,
      key_prefix TEXT NOT NULL,
      app TEXT NOT NULL DEFAULT 'EASY_STOCK',
      edition TEXT NOT NULL DEFAULT 'PRO',
      tenant_name TEXT NOT NULL DEFAULT '',
      max_devices INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT NOT NULL DEFAULT '',
      features_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS license_device_bindings (
      key_hash TEXT NOT NULL REFERENCES issued_licenses(key_hash) ON DELETE CASCADE,
      hwid TEXT NOT NULL,
      machine_name TEXT NOT NULL DEFAULT '',
      mac_address TEXT,
      ip_address TEXT,
      first_activated_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL,
      PRIMARY KEY (key_hash, hwid)
    );
    CREATE TABLE IF NOT EXISTS license_audit_log (
      id TEXT PRIMARY KEY,
      key_hash TEXT NOT NULL,
      hwid TEXT NOT NULL,
      event_type TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);
  const cols = db
    .prepare(`PRAGMA table_info(issued_licenses)`)
    .all<{ name: string }>()
    .map((c) => c.name);
  if (!cols.includes('features_json')) {
    db.exec(`ALTER TABLE issued_licenses ADD COLUMN features_json TEXT NOT NULL DEFAULT '{}'`);
  }
}

export class OnlineLicenseRegistry {
  constructor(private readonly fallbackDb?: SqliteConnection) {
    if (fallbackDb) {
      ensureSqliteLicenseTables(fallbackDb);
    }
  }

  private getSql() {
    if (process.env.VITEST && this.fallbackDb) return null;
    return getNeonSql();
  }

  private async logEvent(keyHash: string, hwid: string, eventType: string, details: string): Promise<void> {
    const id = randomUUID();
    const now = new Date().toISOString();
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      await sql`
        INSERT INTO license_audit_log (id, key_hash, hwid, event_type, details, created_at)
        VALUES (${id}, ${keyHash}, ${hwid}, ${eventType}, ${details}, ${now})
      `;
      return;
    }
    if (this.fallbackDb) {
      this.fallbackDb
        .prepare(
          `INSERT INTO license_audit_log (id, key_hash, hwid, event_type, details, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .run(id, keyHash, hwid, eventType, details, now);
    }
  }

  async issueLicense(input: GenerateOnlineLicenseInput): Promise<{
    licenseKey: string;
    summary: IssuedLicenseSummary;
  }> {
    const app: LicenseApp = input.app ?? 'EASY_STOCK';
    const edition: AppEdition = input.edition;
    const maxDevices = Math.min(Math.max(Math.floor(input.maxDevices ?? 1), 1), 999);
    const tenantName = (input.tenantName || 'Client').trim().slice(0, 120);
    const expiresAt =
      input.expiresAt && input.expiresAt.trim() && input.expiresAt.toUpperCase() !== 'LIFETIME'
        ? new Date(input.expiresAt).toISOString()
        : null;
    const notes = (input.notes ?? '').trim().slice(0, 300);
    const features = normalizeLicenseFeatures(input.features, edition);
    const featuresJson = JSON.stringify(features);
    const createdAt = new Date().toISOString();

    const licenseKey = generateRandomKeyString(app, edition, maxDevices);
    const keyHash = hashKey(licenseKey);
    const keyPrefix = maskLicenseKey(licenseKey);

    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      await sql`
        INSERT INTO issued_licenses (key_hash, key_prefix, app, edition, tenant_name, max_devices, expires_at, status, notes, features_json, created_at)
        VALUES (${keyHash}, ${keyPrefix}, ${app}, ${edition}, ${tenantName}, ${maxDevices}, ${expiresAt}, 'ACTIVE', ${notes}, ${featuresJson}, ${createdAt})
      `;
    } else if (this.fallbackDb) {
      this.fallbackDb
        .prepare(
          `INSERT INTO issued_licenses (key_hash, key_prefix, app, edition, tenant_name, max_devices, expires_at, status, notes, features_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
        )
        .run(
          keyHash,
          keyPrefix,
          app,
          edition,
          tenantName,
          maxDevices,
          expiresAt,
          notes,
          featuresJson,
          createdAt,
        );
    } else {
      throw new Error('No database configured for license registry');
    }

    await this.logEvent(
      keyHash,
      'ADMIN',
      'LICENSE_ISSUED',
      `${app}/${edition} maxDevices=${maxDevices} maxEmp=${features.maxEmployees} lan=${features.allowLanHost ? features.maxLanStations : 0} tenant=${tenantName}`,
    );

    return {
      licenseKey,
      summary: {
        keyHash,
        keyPrefix,
        app,
        edition,
        tenantName,
        maxDevices,
        boundDevices: 0,
        expiresAt,
        status: 'ACTIVE',
        notes,
        createdAt,
        features,
      },
    };
  }

  async activateLicense(params: {
    licenseKey: string;
    hwid: string;
    machineName?: string;
    macAddress?: string | null;
    app?: LicenseApp;
    ipAddress?: string;
  }): Promise<OnlineActivationResponse> {
    const hwid = params.hwid.trim().toUpperCase();
    const expectedApp: LicenseApp = params.app ?? 'EASY_STOCK';
    const parsed = parseOnlineLicenseKeyFormat(params.licenseKey);

    if (!parsed.validFormat || !parsed.normalized) {
      const fakeHash = hashKey(params.licenseKey || 'EMPTY');
      await this.logEvent(fakeHash, hwid, 'REJECT_INVALID_FORMAT', 'Malformed license key submitted');
      return {
        ok: false,
        code: 'LICENSE_INVALID_FORMAT',
        error: 'Invalid license key format. This key was not issued by PixelForge.',
        terminate: true,
      };
    }

    const keyHash = hashKey(parsed.normalized);
    return this.verifyAndBindByHash({
      keyHash,
      hwid,
      expectedApp,
      machineName: params.machineName ?? 'Unknown-PC',
      macAddress: params.macAddress ?? null,
      ipAddress: params.ipAddress ?? '',
      allowNewBinding: true,
    });
  }

  async heartbeat(params: {
    keyHash: string;
    hwid: string;
    app?: LicenseApp;
    machineName?: string;
    ipAddress?: string;
  }): Promise<OnlineActivationResponse> {
    return this.verifyAndBindByHash({
      keyHash: params.keyHash.trim().toLowerCase(),
      hwid: params.hwid.trim().toUpperCase(),
      expectedApp: params.app ?? 'EASY_STOCK',
      machineName: params.machineName ?? 'Unknown-PC',
      macAddress: null,
      ipAddress: params.ipAddress ?? '',
      allowNewBinding: false,
    });
  }

  private async verifyAndBindByHash(params: {
    keyHash: string;
    hwid: string;
    expectedApp: LicenseApp;
    machineName: string;
    macAddress: string | null;
    ipAddress: string;
    allowNewBinding: boolean;
  }): Promise<OnlineActivationResponse> {
    const { keyHash, hwid, expectedApp } = params;
    const now = new Date();
    const nowIso = now.toISOString();

    type IssuedLicenseRow = {
      key_hash: string;
      key_prefix: string;
      app: string;
      edition: string;
      tenant_name: string;
      max_devices: number;
      expires_at: string | null;
      status: string;
      features_json: string | null;
    };

    let licRow: IssuedLicenseRow | null = null;
    let bindings: Array<{ hwid: string }> = [];

    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      const rows = (await sql`
        SELECT key_hash, key_prefix, app, edition, tenant_name, max_devices, expires_at, status, features_json
        FROM issued_licenses
        WHERE key_hash = ${keyHash}
        LIMIT 1
      `) as IssuedLicenseRow[];
      licRow = rows[0] ?? null;
      if (licRow) {
        bindings = (await sql`
          SELECT hwid FROM license_device_bindings WHERE key_hash = ${keyHash}
        `) as Array<{ hwid: string }>;
      }
    } else if (this.fallbackDb) {
      licRow =
        this.fallbackDb
          .prepare(
            `SELECT key_hash, key_prefix, app, edition, tenant_name, max_devices, expires_at, status, features_json
             FROM issued_licenses WHERE key_hash = ? LIMIT 1`,
          )
          .get<IssuedLicenseRow>(keyHash) ?? null;
      if (licRow) {
        bindings = this.fallbackDb
          .prepare(`SELECT hwid FROM license_device_bindings WHERE key_hash = ?`)
          .all<{ hwid: string }>(keyHash);
      }
    } else {
      return {
        ok: false,
        code: 'LICENSE_SERVER_UNAVAILABLE',
        error: 'License database is not configured',
        terminate: false,
      };
    }

    if (!licRow) {
      await this.logEvent(keyHash, hwid, 'REJECT_NOT_FOUND', 'Key does not exist in issued_licenses');
      return {
        ok: false,
        code: 'LICENSE_NOT_FOUND',
        error: 'Unregistered license key. Security violation detected — application will close.',
        terminate: true,
      };
    }

    if (licRow.app !== expectedApp) {
      await this.logEvent(keyHash, hwid, 'REJECT_APP_MISMATCH', `Expected ${expectedApp}, got ${licRow.app}`);
      return {
        ok: false,
        code: 'LICENSE_APP_MISMATCH',
        error: `License key is not valid for ${expectedApp}.`,
        terminate: true,
      };
    }

    if (licRow.status !== 'ACTIVE') {
      await this.logEvent(keyHash, hwid, 'REJECT_REVOKED', `Status=${licRow.status}`);
      return {
        ok: false,
        code: 'LICENSE_REVOKED',
        error: 'This license has been revoked by PixelForge. Application will close.',
        terminate: true,
      };
    }

    let parsedRawFeatures: unknown = {};
    try {
      parsedRawFeatures = licRow.features_json ? JSON.parse(licRow.features_json) : {};
    } catch {
      parsedRawFeatures = {};
    }
    const features = normalizeLicenseFeatures(parsedRawFeatures, licRow.edition as AppEdition);

    if (features.lockedHwid && features.lockedHwid.toUpperCase() !== hwid.toUpperCase()) {
      await this.logEvent(
        keyHash,
        hwid,
        'REJECT_LOCKED_HWID',
        `Locked to ${features.lockedHwid}, received ${hwid}`,
      );
      return {
        ok: false,
        code: 'LICENSE_HWID_MISMATCH',
        error: 'This license is pre-locked to a different hardware device.',
        terminate: true,
      };
    }

    const licenseExpiresIso = licRow.expires_at ? new Date(licRow.expires_at).toISOString() : null;
    if (licenseExpiresIso && new Date(licenseExpiresIso).getTime() < now.getTime()) {
      await this.logEvent(keyHash, hwid, 'REJECT_EXPIRED', `Expired at ${licenseExpiresIso}`);
      return {
        ok: false,
        code: 'LICENSE_EXPIRED',
        error: `This license expired on ${licenseExpiresIso.slice(0, 10)}.`,
        terminate: true,
      };
    }

    const alreadyBound = bindings.some((b) => b.hwid.toUpperCase() === hwid);
    let boundDevices = bindings.length;

    if (alreadyBound) {
      if (sql) {
        await sql`
          UPDATE license_device_bindings
          SET last_seen_at = ${nowIso}, machine_name = ${params.machineName}, ip_address = ${params.ipAddress}
          WHERE key_hash = ${keyHash} AND hwid = ${hwid}
        `;
      } else if (this.fallbackDb) {
        this.fallbackDb
          .prepare(
            `UPDATE license_device_bindings SET last_seen_at = ?, machine_name = ?, ip_address = ? WHERE key_hash = ? AND hwid = ?`,
          )
          .run(nowIso, params.machineName, params.ipAddress, keyHash, hwid);
      }
      await this.logEvent(keyHash, hwid, 'HEARTBEAT_OK', `Verified bound device (${boundDevices}/${licRow.max_devices})`);
    } else {
      if (!params.allowNewBinding) {
        await this.logEvent(keyHash, hwid, 'REJECT_UNBOUND_HEARTBEAT', 'HWID is not bound to this license');
        return {
          ok: false,
          code: 'LICENSE_TAMPER_DETECTED',
          error: 'Hardware mismatch detected. License is not bound to this device.',
          terminate: true,
        };
      }

      if (boundDevices >= licRow.max_devices) {
        await this.logEvent(
          keyHash,
          hwid,
          'REJECT_LIMIT_EXCEEDED',
          `Already used on ${boundDevices}/${licRow.max_devices} devices`,
        );
        return {
          ok: false,
          code: 'LICENSE_ALREADY_USED',
          error: `This license has already reached its maximum limit (${licRow.max_devices} device(s)). Application will close.`,
          terminate: true,
        };
      }

      if (sql) {
        await sql`
          INSERT INTO license_device_bindings (key_hash, hwid, machine_name, mac_address, ip_address, first_activated_at, last_seen_at)
          VALUES (${keyHash}, ${hwid}, ${params.machineName}, ${params.macAddress}, ${params.ipAddress}, ${nowIso}, ${nowIso})
        `;
      } else if (this.fallbackDb) {
        this.fallbackDb
          .prepare(
            `INSERT INTO license_device_bindings (key_hash, hwid, machine_name, mac_address, ip_address, first_activated_at, last_seen_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(keyHash, hwid, params.machineName, params.macAddress, params.ipAddress, nowIso, nowIso);
      }
      boundDevices += 1;
      await this.logEvent(keyHash, hwid, 'ACTIVATE_OK', `Bound new device (${boundDevices}/${licRow.max_devices})`);
    }

    const leaseExpires = new Date(now.getTime() + LEASE_GRACE_DAYS * 24 * 60 * 60 * 1000);
    const leasePayload: OnlineLicenseLeasePayload = {
      version: 3,
      keyHash,
      keyPrefix: licRow.key_prefix,
      app: licRow.app as LicenseApp,
      edition: licRow.edition as AppEdition,
      tenantName: licRow.tenant_name,
      maxDevices: Number(licRow.max_devices),
      boundDevices,
      hwid,
      issuedAt: nowIso,
      leaseExpiresAt: leaseExpires.toISOString(),
      licenseExpiresAt: licenseExpiresIso,
      nonce: randomBytes(12).toString('hex'),
      features,
    };

    const lease = signLease(leasePayload);
    return { ok: true, lease };
  }

  async listIssuedLicenses(limit = 100): Promise<IssuedLicenseSummary[]> {
    const clamped = Math.min(Math.max(limit, 1), 500);
    const parseRowFeatures = (raw: unknown, edition: AppEdition): LicenseFeatures => {
      try {
        const parsed = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : {};
        return normalizeLicenseFeatures(parsed, edition);
      } catch {
        return normalizeLicenseFeatures({}, edition);
      }
    };
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      const rows = (await sql`
        SELECT l.key_hash, l.key_prefix, l.app, l.edition, l.tenant_name, l.max_devices,
               l.expires_at, l.status, l.notes, l.features_json, l.created_at,
               COUNT(b.hwid)::int AS bound_devices
        FROM issued_licenses l
        LEFT JOIN license_device_bindings b ON b.key_hash = l.key_hash
        GROUP BY l.key_hash
        ORDER BY l.created_at DESC
        LIMIT ${clamped}
      `) as Array<Record<string, unknown>>;
      return rows.map((r) => {
        const ed = String(r.edition) as AppEdition;
        return {
          keyHash: String(r.key_hash),
          keyPrefix: String(r.key_prefix),
          app: String(r.app) as LicenseApp,
          edition: ed,
          tenantName: String(r.tenant_name ?? ''),
          maxDevices: Number(r.max_devices ?? 1),
          boundDevices: Number(r.bound_devices ?? 0),
          expiresAt: r.expires_at ? new Date(String(r.expires_at)).toISOString() : null,
          status: String(r.status) as 'ACTIVE' | 'REVOKED',
          notes: String(r.notes ?? ''),
          createdAt: new Date(String(r.created_at)).toISOString(),
          features: parseRowFeatures(r.features_json, ed),
        };
      });
    }
    if (this.fallbackDb) {
      const rows = this.fallbackDb
        .prepare(
          `SELECT l.key_hash, l.key_prefix, l.app, l.edition, l.tenant_name, l.max_devices,
                  l.expires_at, l.status, l.notes, l.features_json, l.created_at,
                  COUNT(b.hwid) AS bound_devices
           FROM issued_licenses l
           LEFT JOIN license_device_bindings b ON b.key_hash = l.key_hash
           GROUP BY l.key_hash
           ORDER BY l.created_at DESC
           LIMIT ?`,
        )
        .all<Record<string, unknown>>(clamped);
      return rows.map((r) => {
        const ed = String(r.edition) as AppEdition;
        return {
          keyHash: String(r.key_hash),
          keyPrefix: String(r.key_prefix),
          app: String(r.app) as LicenseApp,
          edition: ed,
          tenantName: String(r.tenant_name ?? ''),
          maxDevices: Number(r.max_devices ?? 1),
          boundDevices: Number(r.bound_devices ?? 0),
          expiresAt: r.expires_at ? String(r.expires_at) : null,
          status: String(r.status) as 'ACTIVE' | 'REVOKED',
          notes: String(r.notes ?? ''),
          createdAt: String(r.created_at),
          features: parseRowFeatures(r.features_json, ed),
        };
      });
    }
    return [];
  }

  async getLicenseDevices(keyHash: string): Promise<LicenseDeviceBinding[]> {
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      const rows = (await sql`
        SELECT key_hash, hwid, machine_name, mac_address, first_activated_at, last_seen_at
        FROM license_device_bindings WHERE key_hash = ${keyHash}
        ORDER BY first_activated_at DESC
      `) as Array<Record<string, unknown>>;
      return rows.map((r) => ({
        keyHash: String(r.key_hash),
        hwid: String(r.hwid),
        machineName: String(r.machine_name ?? ''),
        macAddress: r.mac_address ? String(r.mac_address) : null,
        firstActivatedAt: new Date(String(r.first_activated_at)).toISOString(),
        lastSeenAt: new Date(String(r.last_seen_at)).toISOString(),
      }));
    }
    if (this.fallbackDb) {
      const rows = this.fallbackDb
        .prepare(
          `SELECT key_hash, hwid, machine_name, mac_address, first_activated_at, last_seen_at
           FROM license_device_bindings WHERE key_hash = ? ORDER BY first_activated_at DESC`,
        )
        .all<Record<string, unknown>>(keyHash);
      return rows.map((r) => ({
        keyHash: String(r.key_hash),
        hwid: String(r.hwid),
        machineName: String(r.machine_name ?? ''),
        macAddress: r.mac_address ? String(r.mac_address) : null,
        firstActivatedAt: String(r.first_activated_at),
        lastSeenAt: String(r.last_seen_at),
      }));
    }
    return [];
  }

  async setLicenseStatus(keyHash: string, status: 'ACTIVE' | 'REVOKED'): Promise<{ ok: boolean }> {
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      await sql`UPDATE issued_licenses SET status = ${status} WHERE key_hash = ${keyHash}`;
    } else if (this.fallbackDb) {
      this.fallbackDb
        .prepare(`UPDATE issued_licenses SET status = ? WHERE key_hash = ?`)
        .run(status, keyHash);
    }
    await this.logEvent(keyHash, 'ADMIN', `STATUS_${status}`, `License status changed to ${status}`);
    return { ok: true };
  }

  async resetDevices(keyHash: string): Promise<{ ok: boolean }> {
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      await sql`DELETE FROM license_device_bindings WHERE key_hash = ${keyHash}`;
    } else if (this.fallbackDb) {
      this.fallbackDb.prepare(`DELETE FROM license_device_bindings WHERE key_hash = ?`).run(keyHash);
    }
    await this.logEvent(keyHash, 'ADMIN', 'DEVICES_RESET', 'Cleared all bound hardware devices');
    return { ok: true };
  }

  async listAuditLogs(limit = 100): Promise<LicenseAuditEntry[]> {
    const clamped = Math.min(Math.max(limit, 1), 500);
    const sql = this.getSql();
    if (sql) {
      await ensureNeonLicenseTables(sql);
      const rows = (await sql`
        SELECT id, key_hash, hwid, event_type, details, created_at
        FROM license_audit_log ORDER BY created_at DESC LIMIT ${clamped}
      `) as Array<Record<string, unknown>>;
      return rows.map((r) => ({
        id: String(r.id),
        keyHash: String(r.key_hash),
        hwid: String(r.hwid),
        eventType: String(r.event_type),
        details: String(r.details ?? ''),
        createdAt: new Date(String(r.created_at)).toISOString(),
      }));
    }
    if (this.fallbackDb) {
      const rows = this.fallbackDb
        .prepare(
          `SELECT id, key_hash, hwid, event_type, details, created_at
           FROM license_audit_log ORDER BY created_at DESC LIMIT ?`,
        )
        .all<Record<string, unknown>>(clamped);
      return rows.map((r) => ({
        id: String(r.id),
        keyHash: String(r.key_hash),
        hwid: String(r.hwid),
        eventType: String(r.event_type),
        details: String(r.details ?? ''),
        createdAt: String(r.created_at),
      }));
    }
    return [];
  }
}

// Legacy v1/v2 Neon helper preserved for backward compatibility
export async function redeemLicenseInNeon(input: RedeemLicenseInput): Promise<RedeemLicenseResult> {
  const sql = getNeonSql();
  if (!sql) {
    return { ok: false, status: 'rejected_different_machine', error: 'DATABASE_URL is not configured' };
  }
  await ensureNeonLicenseTables(sql);

  const keyHash = hashKey(input.licenseKey);
  const machineCode = input.machineCode.trim().toUpperCase();
  const macAddress = input.macAddress?.trim().toUpperCase() || null;
  const edition = input.edition?.trim().toUpperCase() || 'UNKNOWN';
  const tenantSeed = input.tenantSeed?.trim().toUpperCase() || null;

  const existing = (await sql`
    SELECT key_hash, edition, machine_code, mac_address, tenant_seed, activated_at
    FROM license_activations
    WHERE key_hash = ${keyHash}
    LIMIT 1
  `) as Array<{
    key_hash: string;
    edition: string;
    machine_code: string;
    mac_address: string | null;
    tenant_seed: string | null;
    activated_at: string;
  }>;

  if (existing.length > 0) {
    const row = existing[0];
    if (row.machine_code === machineCode || (macAddress && row.mac_address === macAddress)) {
      return {
        ok: true,
        status: 'already_activated_same_machine',
        record: {
          keyHash: row.key_hash,
          edition: row.edition,
          machineCode: row.machine_code,
          macAddress: row.mac_address,
          tenantSeed: row.tenant_seed,
          activatedAt: new Date(row.activated_at).toISOString(),
        },
      };
    }
    return {
      ok: false,
      status: 'rejected_different_machine',
      error: 'This one-time license key has already been activated on another machine.',
    };
  }

  const inserted = (await sql`
    INSERT INTO license_activations (key_hash, edition, machine_code, mac_address, tenant_seed)
    VALUES (${keyHash}, ${edition}, ${machineCode}, ${macAddress}, ${tenantSeed})
    RETURNING key_hash, edition, machine_code, mac_address, tenant_seed, activated_at
  `) as Array<{
    key_hash: string;
    edition: string;
    machine_code: string;
    mac_address: string | null;
    tenant_seed: string | null;
    activated_at: string;
  }>;

  const row = inserted[0];
  return {
    ok: true,
    status: 'activated',
    record: {
      keyHash: row.key_hash,
      edition: row.edition,
      machineCode: row.machine_code,
      macAddress: row.mac_address,
      tenantSeed: row.tenant_seed,
      activatedAt: new Date(row.activated_at).toISOString(),
    },
  };
}

export async function listLicenseActivationsFromNeon(limit = 50): Promise<LicenseActivationRecord[]> {
  const sql = getNeonSql();
  if (!sql) return [];
  await ensureNeonLicenseTables(sql);

  const rows = (await sql`
    SELECT key_hash, edition, machine_code, mac_address, tenant_seed, activated_at
    FROM license_activations
    ORDER BY activated_at DESC
    LIMIT ${Math.min(Math.max(limit, 1), 200)}
  `) as Array<{
    key_hash: string;
    edition: string;
    machine_code: string;
    mac_address: string | null;
    tenant_seed: string | null;
    activated_at: string;
  }>;

  return rows.map((r) => ({
    keyHash: r.key_hash,
    edition: r.edition,
    machineCode: r.machine_code,
    macAddress: r.mac_address,
    tenantSeed: r.tenant_seed,
    activatedAt: new Date(r.activated_at).toISOString(),
  }));
}

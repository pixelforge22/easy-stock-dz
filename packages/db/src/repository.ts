import {
  AppEdition,
  AuthenticatedUser,
  calculateInvoiceTotals,
  calculateNewWac,
  CompanyProfile,
  createAllPermissions,
  DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
  DocumentType,
  EDITIONS,
  evaluateInstallmentStatus,
  generateInstallmentSchedule,
  generateLicenseKey,
  hasEditionFeature,
  InvoiceTemplate,
  LicenseState,
  normalizeMachineId,
  normalizePermissions,
  PaymentMethod,
  roundDzd,
  SalesLineInput,
  StationMode,
  TaxRegime,
  TvaRate,
  UserPermissions,
  UserRole,
  validateLicenseKey,
  verifyLicenseKey,
} from '@sahl/shared';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { runInTransaction, SqliteConnection } from './client.js';
import { hashSecret, verifySecret } from './seed.js';

export interface CreateSaleRequest {
  docType: DocumentType;
  branchId?: string;
  warehouseId?: string;
  customerId?: string;
  cashboxId?: string;
  shiftId?: string;
  userId?: string;
  userName?: string;
  paymentMethod: PaymentMethod;
  paidAmountDzd?: number;
  applyStampToPosTicket?: boolean;
  tableId?: string;
  notes?: string;
  lines: SalesLineInput[];
  installmentConfig?: {
    downPaymentDzd: number;
    installmentCount: number;
    frequency: 'WEEKLY' | 'MONTHLY';
    startDateIso: string;
  };
}

export interface CreatePurchaseRequest {
  branchId?: string;
  warehouseId?: string;
  supplierId: string;
  cashboxId?: string;
  userId?: string;
  userName?: string;
  paymentMethod: PaymentMethod;
  paidAmountDzd?: number;
  notes?: string;
  lines: Array<{
    productId: string;
    quantity: number;
    unitCostHtDzd: number;
    tvaRate: TvaRate;
    serialNumbers?: string[];
    batchCode?: string;
    expiryDate?: string;
  }>;
}

export class SahlRepository {
  constructor(private readonly db: SqliteConnection) {}

  private logAudit(
    userId: string | undefined,
    userName: string | undefined,
    action: string,
    entityType: string,
    entityId: string,
    details: Record<string, unknown>,
  ): void {
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, user_id, user_name, action, entity_type, entity_id, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        randomUUID(),
        userId ?? null,
        userName ?? 'System',
        action,
        entityType,
        entityId,
        JSON.stringify(details),
        new Date().toISOString(),
      );
  }

  private enqueueSync(
    entityType: string,
    entityId: string,
    operation: 'UPSERT' | 'DELETE',
    payload: unknown,
  ): void {
    this.db
      .prepare(
        `INSERT INTO sync_outbox (id, entity_type, entity_id, operation, payload_json, synced, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?)`,
      )
      .run(
        randomUUID(),
        entityType,
        entityId,
        operation,
        JSON.stringify(payload),
        new Date().toISOString(),
      );
  }

  private nextDocumentNumber(docType: DocumentType | 'PURCHASE'): string {
    const year = new Date().getFullYear();
    const key = `${docType}-${year}`;
    const existing = this.db
      .prepare('SELECT last_number FROM sequential_counters WHERE counter_key = ?')
      .get<{ last_number: number }>(key);

    const nextNum = (existing?.last_number ?? 0) + 1;
    if (existing) {
      this.db
        .prepare('UPDATE sequential_counters SET last_number = ? WHERE counter_key = ?')
        .run(nextNum, key);
    } else {
      this.db
        .prepare(
          'INSERT INTO sequential_counters (counter_key, fiscal_year, last_number) VALUES (?, ?, ?)',
        )
        .run(key, year, nextNum);
    }

    const prefixMap: Record<string, string> = {
      FACTURE: 'FAC',
      POS_TICKET: 'POS',
      BON_LIVRAISON: 'BL',
      DEVIS: 'DEV',
      AVOIR: 'AV',
      PURCHASE: 'ACH',
    };
    return `${prefixMap[docType] ?? 'DOC'}-${year}-${String(nextNum).padStart(5, '0')}`;
  }

  getLicenseState(): LicenseState {
    const row = this.db
      .prepare('SELECT edition, license_key, activated_at FROM license_state LIMIT 1')
      .get<{ edition: string; license_key: string; activated_at: string }>();

    const edition: AppEdition =
      row?.edition === 'STARTER' || row?.edition === 'PRO' || row?.edition === 'ENTERPRISE'
        ? row.edition
        : 'PRO';

    return {
      edition,
      licenseKey: row?.license_key ?? generateLicenseKey(edition, 'DZ01'),
      activatedAt: row?.activated_at ?? new Date().toISOString(),
      definition: EDITIONS[edition],
    };
  }

  private ensureRedeemedKeysTable(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS redeemed_license_keys (
        key_hash TEXT PRIMARY KEY,
        edition TEXT NOT NULL,
        machine_code TEXT,
        redeemed_at TEXT NOT NULL
      )
    `);
  }

  activateLicense(
    licenseKey: string,
    actor?: { userId?: string; userName?: string },
    options?: { machineId?: string | null; requireOneTime?: boolean },
  ): LicenseState {
    const normalized = licenseKey.trim().toUpperCase();
    let edition: AppEdition | null = null;
    let machineCode: string | null = options?.machineId
      ? normalizeMachineId(options.machineId)
      : null;

    if (normalized.startsWith('PF2-')) {
      const check = verifyLicenseKey(normalized, {
        expectedApp: 'EASY_STOCK',
        machineId: options?.machineId,
      });
      if (!check.valid || !check.edition) {
        throw new Error(check.reason ?? 'Invalid Easy license key');
      }
      edition = check.edition;
      machineCode = check.machineCode ?? machineCode;
    } else {
      edition = validateLicenseKey(normalized);
      if (!edition) {
        throw new Error('Invalid Easy license key');
      }
    }

    this.ensureRedeemedKeysTable();
    const keyHash = createHash('sha256').update(normalized).digest('hex');
    const existing = this.db
      .prepare('SELECT key_hash FROM redeemed_license_keys WHERE key_hash = ? LIMIT 1')
      .get<{ key_hash: string }>(keyHash);

    if (existing && options?.requireOneTime) {
      throw new Error('This one-time activation code has already been redeemed');
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO redeemed_license_keys (key_hash, edition, machine_code, redeemed_at)
         VALUES (?, ?, ?, ?)`,
      )
      .run(keyHash, edition, machineCode, now);

    this.db
      .prepare(
        `INSERT INTO license_state (id, edition, license_key, activated_at, updated_at)
         VALUES ('default', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET edition=excluded.edition, license_key=excluded.license_key, activated_at=excluded.activated_at, updated_at=excluded.updated_at`,
      )
      .run(edition, normalized, now, now);
    this.logAudit(actor?.userId, actor?.userName, 'ACTIVATE_LICENSE', 'LICENSE', edition, {
      licenseKey: normalized,
      machineCode,
    });
    return this.getLicenseState();
  }

  switchEdition(edition: AppEdition, actor?: { userId?: string; userName?: string }): LicenseState {
    const key = generateLicenseKey(edition, 'DZ01');
    return this.activateLicense(key, actor);
  }

  saveVerifiedOnlineLicense(
    edition: AppEdition,
    maskedKey: string,
    actor?: { userId?: string; userName?: string },
  ): LicenseState {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO license_state (id, edition, license_key, activated_at, updated_at)
         VALUES ('default', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET edition=excluded.edition, license_key=excluded.license_key, activated_at=excluded.activated_at, updated_at=excluded.updated_at`,
      )
      .run(edition, maskedKey, now, now);
    this.logAudit(actor?.userId, actor?.userName, 'ONLINE_LICENSE_VERIFIED', 'LICENSE', edition, {
      maskedKey,
    });
    return this.getLicenseState();
  }

  getSecurityState(): {
    hwidHash: string;
    leaseEnvelope: string;
    lastMonotonicTs: number;
    updatedAt: string;
  } | null {
    const row = this.db
      .prepare(
        'SELECT hwid_hash, lease_envelope, last_monotonic_ts, updated_at FROM security_state WHERE id = ?',
      )
      .get<{
        hwid_hash: string;
        lease_envelope: string;
        last_monotonic_ts: number;
        updated_at: string;
      }>('default');
    if (!row) return null;
    return {
      hwidHash: row.hwid_hash,
      leaseEnvelope: row.lease_envelope,
      lastMonotonicTs: Number(row.last_monotonic_ts),
      updatedAt: row.updated_at,
    };
  }

  saveSecurityState(hwidHash: string, leaseEnvelope: string, monotonicTs: number): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO security_state (id, hwid_hash, lease_envelope, last_monotonic_ts, updated_at)
         VALUES ('default', ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           hwid_hash = excluded.hwid_hash,
           lease_envelope = excluded.lease_envelope,
           last_monotonic_ts = MAX(security_state.last_monotonic_ts, excluded.last_monotonic_ts),
           updated_at = excluded.updated_at`,
      )
      .run(hwidHash, leaseEnvelope, monotonicTs, now);
  }

  clearSecurityState(): void {
    this.db.prepare(`DELETE FROM security_state WHERE id = 'default'`).run();
    this.db
      .prepare(
        `UPDATE license_state SET license_key = '', edition = 'STARTER', updated_at = ? WHERE id = 'default'`,
      )
      .run(new Date().toISOString());
  }

  getLanConfig(): {
    hostEnabled: boolean;
    hostPort: number;
    pairingCode: string;
    stationMode: StationMode;
    masterUrl: string;
  } {
    const row = this.db
      .prepare(
        'SELECT host_enabled, host_port, pairing_code, station_mode, master_url FROM lan_config WHERE id = ?',
      )
      .get<Record<string, unknown>>('default');
    if (!row) {
      const pairingCode = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO lan_config (id, host_enabled, host_port, pairing_code, station_mode, master_url, updated_at)
           VALUES ('default', 0, 4321, ?, 'FULL', '', ?)`,
        )
        .run(pairingCode, now);
      return {
        hostEnabled: false,
        hostPort: 4321,
        pairingCode,
        stationMode: 'FULL',
        masterUrl: '',
      };
    }
    return {
      hostEnabled: Boolean(row.host_enabled),
      hostPort: Number(row.host_port || 4321),
      pairingCode: String(row.pairing_code || ''),
      stationMode: String(row.station_mode || 'FULL') as StationMode,
      masterUrl: String(row.master_url || ''),
    };
  }

  updateLanConfig(patch: {
    hostEnabled?: boolean;
    hostPort?: number;
    pairingCode?: string;
    stationMode?: StationMode;
    masterUrl?: string;
  }) {
    const current = this.getLanConfig();
    const next = {
      hostEnabled: patch.hostEnabled ?? current.hostEnabled,
      hostPort: patch.hostPort ?? current.hostPort,
      pairingCode: patch.pairingCode ?? current.pairingCode,
      stationMode: patch.stationMode ?? current.stationMode,
      masterUrl: patch.masterUrl ?? current.masterUrl,
    };
    this.db
      .prepare(
        `UPDATE lan_config SET host_enabled = ?, host_port = ?, pairing_code = ?, station_mode = ?, master_url = ?, updated_at = ? WHERE id = 'default'`,
      )
      .run(
        next.hostEnabled ? 1 : 0,
        next.hostPort,
        next.pairingCode,
        next.stationMode,
        next.masterUrl,
        new Date().toISOString(),
      );
    return next;
  }

  getCompanyProfile(): CompanyProfile {
    const row = this.db
      .prepare('SELECT * FROM company_profiles LIMIT 1')
      .get<Record<string, unknown>>();
    if (!row) {
      throw new Error('Company profile not initialized');
    }
    return {
      id: String(row.id),
      businessName: String(row.business_name),
      legalForm: String(row.legal_form),
      capitalSocialDzd: Number(row.capital_social_dzd ?? 0),
      address: String(row.address),
      wilaya: String(row.wilaya),
      phone: String(row.phone),
      email: String(row.email ?? ''),
      rc: String(row.rc),
      nif: String(row.nif),
      nis: String(row.nis),
      ai: String(row.ai),
      taxRegime: (row.tax_regime as TaxRegime) ?? 'REEL',
      defaultCurrency: 'DZD',
      timbreBrackets: row.timbre_brackets_json
        ? JSON.parse(String(row.timbre_brackets_json))
        : DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
      logoDataUrl: String(row.logo_data_url ?? ''),
    };
  }

  updateCompanyProfile(
    patch: Partial<Omit<CompanyProfile, 'id' | 'defaultCurrency'>>,
    actor?: { userId?: string; userName?: string },
  ): CompanyProfile {
    const current = this.getCompanyProfile();
    const merged: CompanyProfile = { ...current, ...patch, defaultCurrency: 'DZD' };
    this.db
      .prepare(
        `UPDATE company_profiles SET
          business_name = ?, legal_form = ?, capital_social_dzd = ?, address = ?,
          wilaya = ?, phone = ?, email = ?, rc = ?, nif = ?, nis = ?, ai = ?,
          tax_regime = ?, timbre_brackets_json = ?, logo_data_url = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        merged.businessName,
        merged.legalForm,
        merged.capitalSocialDzd ?? 0,
        merged.address,
        merged.wilaya,
        merged.phone,
        merged.email ?? '',
        merged.rc,
        merged.nif,
        merged.nis,
        merged.ai,
        merged.taxRegime,
        JSON.stringify(merged.timbreBrackets),
        merged.logoDataUrl ?? '',
        new Date().toISOString(),
        current.id,
      );
    this.logAudit(actor?.userId, actor?.userName, 'UPDATE', 'COMPANY_PROFILE', current.id, patch);
    this.enqueueSync('COMPANY_PROFILE', current.id, 'UPSERT', merged);
    return merged;
  }

  private mapUserRow(row: Record<string, unknown>): AuthenticatedUser {
    const role = String(row.role) as UserRole;
    const isOwner = Boolean(row.is_owner) || role === 'ADMIN';
    let parsedPerms: unknown = null;
    try {
      parsedPerms = row.permissions_json ? JSON.parse(String(row.permissions_json)) : null;
    } catch {
      parsedPerms = null;
    }
    return {
      id: String(row.id),
      username: String(row.username),
      fullName: String(row.full_name),
      role,
      isOwner,
      permissions: normalizePermissions(parsedPerms, role, isOwner),
      branchId: String(row.branch_id),
      active: Boolean(row.active ?? 1),
    };
  }

  authenticateUser(
    usernameOrPin: string,
    secret: string,
    mode: 'PASSWORD' | 'PIN' = 'PASSWORD',
  ): AuthenticatedUser | null {
    if (!secret || !secret.trim()) return null;
    if (mode === 'PIN') {
      const rows = this.db
        .prepare(
          'SELECT id, username, full_name, role, is_owner, permissions_json, pin_hash, branch_id, active FROM users WHERE active = 1',
        )
        .all<Record<string, unknown>>();
      for (const row of rows) {
        const check = verifySecret(secret, String(row.pin_hash ?? ''));
        if (check.valid) {
          if (check.needsRehash) {
            this.db
              .prepare('UPDATE users SET pin_hash = ? WHERE id = ?')
              .run(hashSecret(secret), String(row.id));
          }
          return this.mapUserRow(row);
        }
      }
      return null;
    }

    const row = this.db
      .prepare(
        'SELECT id, username, full_name, role, is_owner, permissions_json, password_hash, branch_id, active FROM users WHERE LOWER(username) = LOWER(?) AND active = 1 LIMIT 1',
      )
      .get<Record<string, unknown>>(usernameOrPin.trim());

    if (!row) return null;
    const check = verifySecret(secret, String(row.password_hash ?? ''));
    if (!check.valid) return null;
    if (check.needsRehash) {
      this.db
        .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(hashSecret(secret), String(row.id));
    }
    return this.mapUserRow(row);
  }

  getUserById(id: string): AuthenticatedUser | null {
    const row = this.db
      .prepare(
        'SELECT id, username, full_name, role, is_owner, permissions_json, branch_id, active FROM users WHERE id = ? LIMIT 1',
      )
      .get<Record<string, unknown>>(id);
    return row ? this.mapUserRow(row) : null;
  }

  listUsers(): Array<AuthenticatedUser & { createdAt: string }> {
    const rows = this.db
      .prepare(
        'SELECT id, username, full_name, role, is_owner, permissions_json, branch_id, active, created_at FROM users ORDER BY is_owner DESC, created_at ASC',
      )
      .all<Record<string, unknown>>();
    return rows.map((r) => ({ ...this.mapUserRow(r), createdAt: String(r.created_at) }));
  }

  hasOwnerAccount(): boolean {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_owner = 1 AND active = 1')
      .get<{ cnt: number }>();
    return (row?.cnt ?? 0) > 0;
  }

  setupOwnerAccount(input: {
    businessName?: string;
    fullName: string;
    username: string;
    password: string;
    pin?: string;
  }): AuthenticatedUser {
    if (this.hasOwnerAccount()) {
      throw new Error('Owner account is already configured.');
    }
    const username = input.username.trim().toLowerCase();
    if (!username || username.length < 2) {
      throw new Error('Username must be at least 2 characters.');
    }
    if (!input.password || input.password.length < 4) {
      throw new Error('Password must be at least 4 characters.');
    }
    const fullName = input.fullName.trim();
    if (!fullName) {
      throw new Error('Owner full name is required.');
    }
    const pin = (input.pin ?? '').trim();
    if (pin && pin.length < 4) {
      throw new Error('PIN must be at least 4 digits.');
    }

    const businessName = (input.businessName ?? '').trim();
    if (businessName) {
      const now = new Date().toISOString();
      this.db
        .prepare('UPDATE company_profiles SET business_name = ?, updated_at = ? WHERE id = ?')
        .run(businessName, now, 'company-default');
    }

    const owner = this.createUser(
      {
        username,
        fullName,
        password: input.password,
        pin: pin || undefined,
        role: 'ADMIN',
        isOwner: true,
        permissions: createAllPermissions(),
      },
      { userName: fullName },
    );

    this.logAudit(owner.id, owner.fullName, 'SETUP_OWNER', 'USER', owner.id, {
      username,
      businessName: businessName || undefined,
    });
    return owner;
  }

  updateOwnProfile(
    userId: string,
    patch: {
      username?: string;
      fullName?: string;
      password?: string;
      pin?: string;
    },
  ): AuthenticatedUser {
    const current = this.getUserById(userId);
    if (!current || !current.active) {
      throw new Error('Account not found or inactive.');
    }
    if (patch.username !== undefined) {
      const nextUsername = patch.username.trim().toLowerCase();
      if (nextUsername.length < 2) {
        throw new Error('Username must be at least 2 characters.');
      }
      if (nextUsername !== current.username.toLowerCase()) {
        const dup = this.db
          .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ? LIMIT 1')
          .get(nextUsername, userId);
        if (dup) {
          throw new Error(`Username "${nextUsername}" is already taken.`);
        }
        this.db.prepare('UPDATE users SET username = ? WHERE id = ?').run(nextUsername, userId);
      }
    }
    const nextFullName = patch.fullName?.trim() || current.fullName;
    this.db.prepare('UPDATE users SET full_name = ? WHERE id = ?').run(nextFullName, userId);

    if (patch.password && patch.password.length > 0) {
      if (patch.password.length < 4) {
        throw new Error('Password must be at least 4 characters.');
      }
      this.db
        .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(hashSecret(patch.password), userId);
    }
    if (patch.pin && patch.pin.trim().length > 0) {
      const cleanPin = patch.pin.trim();
      if (cleanPin.length < 4) {
        throw new Error('PIN must be at least 4 digits.');
      }
      this.db
        .prepare('UPDATE users SET pin_hash = ? WHERE id = ?')
        .run(hashSecret(cleanPin), userId);
    }

    this.logAudit(userId, nextFullName, 'UPDATE_OWN_PROFILE', 'USER', userId, {
      usernameChanged: Boolean(
        patch.username && patch.username.trim().toLowerCase() !== current.username.toLowerCase(),
      ),
      passwordChanged: Boolean(patch.password),
      pinChanged: Boolean(patch.pin),
    });
    return this.getUserById(userId)!;
  }

  createUser(
    input: {
      username: string;
      fullName: string;
      password: string;
      pin?: string;
      role?: UserRole;
      isOwner?: boolean;
      permissions?: Partial<UserPermissions>;
      branchId?: string;
    },
    actor?: { userId?: string; userName?: string },
    limits?: { allowMultiUser?: boolean; maxEmployees?: number },
  ): AuthenticatedUser {
    const username = input.username.trim().toLowerCase();
    if (!username || username.length < 2) {
      throw new Error('Username must be at least 2 characters');
    }
    if (!input.password || input.password.length < 4) {
      throw new Error('Password must be at least 4 characters');
    }
    const existing = this.db
      .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1')
      .get(username);
    if (existing) {
      throw new Error(`Username "${username}" already exists`);
    }
    const isOwner = Boolean(input.isOwner);
    if (!isOwner && limits) {
      if (limits.allowMultiUser === false) {
        throw new Error('Multi-user employee accounts are disabled on your license.');
      }
      if (typeof limits.maxEmployees === 'number' && limits.maxEmployees > 0) {
        const totalRow = this.db
          .prepare('SELECT COUNT(*) AS cnt FROM users WHERE active = 1')
          .get<{ cnt: number }>();
        const totalActive = totalRow?.cnt ?? 0;
        if (totalActive >= limits.maxEmployees) {
          throw new Error(
            `License employee limit reached (${totalActive}/${limits.maxEmployees}). Upgrade your license to add more staff.`,
          );
        }
      }
    }
    const id = `user-${randomUUID().slice(0, 8)}`;
    const role: UserRole = isOwner ? 'ADMIN' : (input.role ?? 'CASHIER');
    const permissions = isOwner
      ? createAllPermissions()
      : normalizePermissions(input.permissions, role, false);
    const pin = (input.pin ?? '').trim() || String(1000 + (randomBytes(2).readUInt16BE(0) % 9000));
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO users (id, username, full_name, role, is_owner, permissions_json, pin_hash, password_hash, branch_id, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      )
      .run(
        id,
        username,
        input.fullName.trim() || username,
        role,
        isOwner ? 1 : 0,
        JSON.stringify(permissions),
        hashSecret(pin),
        hashSecret(input.password),
        input.branchId ?? 'branch-main',
        now,
      );

    this.logAudit(actor?.userId, actor?.userName, 'CREATE_USER', 'USER', id, {
      username,
      role,
      isOwner,
      permissions,
    });
    return this.getUserById(id)!;
  }

  updateUser(
    id: string,
    patch: {
      fullName?: string;
      password?: string;
      pin?: string;
      role?: UserRole;
      permissions?: Partial<UserPermissions>;
      active?: boolean;
    },
    actor?: { userId?: string; userName?: string },
  ): AuthenticatedUser {
    const current = this.getUserById(id);
    if (!current) throw new Error('User not found');

    if (current.isOwner && patch.active === false) {
      const ownerCount = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_owner = 1 AND active = 1')
        .get<{ cnt: number }>();
      if ((ownerCount?.cnt ?? 0) <= 1) {
        throw new Error('Cannot deactivate the last active owner account');
      }
    }

    const nextFullName = patch.fullName?.trim() || current.fullName;
    const nextRole = current.isOwner ? 'ADMIN' : (patch.role ?? current.role);
    const nextPerms = current.isOwner
      ? createAllPermissions()
      : patch.permissions
        ? normalizePermissions({ ...current.permissions, ...patch.permissions }, nextRole, false)
        : current.permissions;
    const nextActive = patch.active ?? current.active;

    this.db
      .prepare(
        `UPDATE users SET full_name = ?, role = ?, permissions_json = ?, active = ? WHERE id = ?`,
      )
      .run(nextFullName, nextRole, JSON.stringify(nextPerms), nextActive ? 1 : 0, id);

    if (patch.password && patch.password.length >= 4) {
      this.db
        .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(hashSecret(patch.password), id);
    }
    if (patch.pin && patch.pin.trim().length >= 4) {
      this.db
        .prepare('UPDATE users SET pin_hash = ? WHERE id = ?')
        .run(hashSecret(patch.pin.trim()), id);
    }

    this.logAudit(actor?.userId, actor?.userName, 'UPDATE_USER', 'USER', id, {
      fullName: nextFullName,
      role: nextRole,
      active: nextActive,
      permissionsUpdated: Boolean(patch.permissions),
      passwordChanged: Boolean(patch.password),
    });
    return this.getUserById(id)!;
  }

  deleteUser(id: string, actor?: { userId?: string; userName?: string }): { deleted: boolean } {
    const current = this.getUserById(id);
    if (!current) throw new Error('User not found');
    if (current.isOwner) {
      const ownerCount = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM users WHERE is_owner = 1 AND active = 1')
        .get<{ cnt: number }>();
      if ((ownerCount?.cnt ?? 0) <= 1) {
        throw new Error('Cannot delete the last active owner account');
      }
    }
    this.db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(id);
    this.logAudit(actor?.userId, actor?.userName, 'DEACTIVATE_USER', 'USER', id, {
      username: current.username,
    });
    return { deleted: true };
  }

  listBranchesAndWarehouses() {
    const branches = this.db.prepare('SELECT * FROM branches ORDER BY is_default DESC, name ASC').all();
    const warehouses = this.db
      .prepare('SELECT * FROM warehouses ORDER BY is_default DESC, name ASC')
      .all();
    const cashboxes = this.db
      .prepare('SELECT * FROM cashboxes ORDER BY is_default DESC, name ASC')
      .all();
    return { branches, warehouses, cashboxes };
  }

  listCategories() {
    return this.db.prepare('SELECT * FROM categories ORDER BY name_ar ASC').all();
  }

  listProducts(search?: string, warehouseId = 'wh-main') {
    const baseSql = `
      SELECT p.*, COALESCE(ws.quantity, 0) AS total_stock,
             c.name_ar AS category_name_ar, c.name_fr AS category_name_fr
      FROM products p
      LEFT JOIN warehouse_stocks ws ON ws.product_id = p.id AND ws.warehouse_id = ?
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.active = 1
    `;
    if (search && search.trim().length > 0) {
      const q = `%${search.trim()}%`;
      return this.db
        .prepare(
          `${baseSql} AND (p.name_ar LIKE ? OR p.name_fr LIKE ? OR p.sku LIKE ? OR p.barcode LIKE ?)
           ORDER BY p.name_ar ASC`,
        )
        .all(warehouseId, q, q, q, q);
    }
    return this.db.prepare(`${baseSql} ORDER BY p.updated_at DESC`).all(warehouseId);
  }

  upsertProduct(
    input: {
      id?: string;
      sku: string;
      barcode?: string;
      nameAr: string;
      nameFr: string;
      categoryId?: string;
      unitName?: string;
      wacCostDzd: number;
      retailPriceDzd: number;
      semiWholesalePriceDzd?: number;
      wholesalePriceDzd?: number;
      tvaRate: TvaRate;
      trackSerial?: boolean;
      trackExpiry?: boolean;
      minStock?: number;
      isRestaurantItem?: boolean;
      initialStockQty?: number;
      warehouseId?: string;
    },
    actor?: { userId?: string; userName?: string },
  ) {
    return runInTransaction(this.db, () => {
      const now = new Date().toISOString();
      const id = input.id ?? randomUUID();
      const warehouseId = input.warehouseId ?? 'wh-main';

      const existing = this.db
        .prepare('SELECT id FROM products WHERE id = ?')
        .get<{ id: string }>(id);

      if (existing) {
        this.db
          .prepare(
            `UPDATE products SET
              sku = ?, barcode = ?, name_ar = ?, name_fr = ?, category_id = ?,
              unit_name = ?, wac_cost_dzd = ?, retail_price_dzd = ?,
              semi_wholesale_price_dzd = ?, wholesale_price_dzd = ?, tva_rate = ?,
              track_serial = ?, track_expiry = ?, min_stock = ?, is_restaurant_item = ?,
              updated_at = ?
             WHERE id = ?`,
          )
          .run(
            input.sku,
            input.barcode ?? null,
            input.nameAr,
            input.nameFr,
            input.categoryId ?? null,
            input.unitName ?? 'pcs',
            input.wacCostDzd,
            input.retailPriceDzd,
            input.semiWholesalePriceDzd ?? input.retailPriceDzd,
            input.wholesalePriceDzd ?? input.retailPriceDzd,
            input.tvaRate,
            input.trackSerial ? 1 : 0,
            input.trackExpiry ? 1 : 0,
            input.minStock ?? 5,
            input.isRestaurantItem ? 1 : 0,
            now,
            id,
          );
      } else {
        this.db
          .prepare(
            `INSERT INTO products (
              id, sku, barcode, name_ar, name_fr, category_id, unit_name, wac_cost_dzd,
              retail_price_dzd, semi_wholesale_price_dzd, wholesale_price_dzd, tva_rate,
              track_serial, track_expiry, min_stock, is_restaurant_item, active, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          )
          .run(
            id,
            input.sku,
            input.barcode ?? null,
            input.nameAr,
            input.nameFr,
            input.categoryId ?? null,
            input.unitName ?? 'pcs',
            input.wacCostDzd,
            input.retailPriceDzd,
            input.semiWholesalePriceDzd ?? input.retailPriceDzd,
            input.wholesalePriceDzd ?? input.retailPriceDzd,
            input.tvaRate,
            input.trackSerial ? 1 : 0,
            input.trackExpiry ? 1 : 0,
            input.minStock ?? 5,
            input.isRestaurantItem ? 1 : 0,
            now,
          );

        const qty = input.initialStockQty ?? 0;
        this.db
          .prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, quantity, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET quantity = excluded.quantity`,
          )
          .run(warehouseId, id, qty, now);

        if (qty !== 0) {
          this.db
            .prepare(
              `INSERT INTO stock_movements (id, product_id, warehouse_id, movement_type, quantity_delta, unit_cost_dzd, reference_type, reference_id, note, created_by, created_at)
               VALUES (?, ?, ?, 'OPENING', ?, ?, 'PRODUCT', ?, 'Initial stock', ?, ?)`,
            )
            .run(randomUUID(), id, warehouseId, qty, input.wacCostDzd, id, actor?.userId ?? null, now);
        }
      }

      this.logAudit(actor?.userId, actor?.userName, existing ? 'UPDATE' : 'CREATE', 'PRODUCT', id, input);
      this.enqueueSync('PRODUCT', id, 'UPSERT', { id, ...input });
      return this.db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    });
  }

  bulkImportProducts(
    rows: Array<{
      sku: string;
      barcode?: string;
      nameAr: string;
      nameFr: string;
      unitName?: string;
      wacCostDzd: number;
      retailPriceDzd: number;
      wholesalePriceDzd?: number;
      tvaRate?: TvaRate;
      initialStockQty?: number;
    }>,
    actor?: { userId?: string; userName?: string },
  ) {
    return runInTransaction(this.db, () => {
      let imported = 0;
      for (const r of rows) {
        const existing = this.db
          .prepare('SELECT id FROM products WHERE sku = ?')
          .get<{ id: string }>(r.sku);
        this.upsertProduct(
          {
            id: existing?.id,
            sku: r.sku,
            barcode: r.barcode,
            nameAr: r.nameAr,
            nameFr: r.nameFr || r.nameAr,
            unitName: r.unitName ?? 'pcs',
            wacCostDzd: Number(r.wacCostDzd) || 0,
            retailPriceDzd: Number(r.retailPriceDzd) || 0,
            wholesalePriceDzd: Number(r.wholesalePriceDzd ?? r.retailPriceDzd) || 0,
            tvaRate: (r.tvaRate === 0 || r.tvaRate === 9 || r.tvaRate === 19 ? r.tvaRate : 19),
            initialStockQty: Number(r.initialStockQty) || 0,
          },
          actor,
        );
        imported++;
      }
      return { imported };
    });
  }

  listStockAlerts(warehouseId = 'wh-main') {
    const lowStock = this.db
      .prepare(
        `SELECT p.id, p.sku, p.name_ar, p.name_fr, p.min_stock, COALESCE(ws.quantity, 0) AS quantity
         FROM products p
         LEFT JOIN warehouse_stocks ws ON ws.product_id = p.id AND ws.warehouse_id = ?
         WHERE p.active = 1 AND COALESCE(ws.quantity, 0) <= p.min_stock`,
      )
      .all(warehouseId);

    const expiringSoon = this.db
      .prepare(
        `SELECT b.*, p.name_ar, p.name_fr, p.sku
         FROM stock_batches b
         JOIN products p ON p.id = b.product_id
         WHERE b.quantity > 0 AND b.expiry_date <= date('now', '+60 days')
         ORDER BY b.expiry_date ASC`,
      )
      .all();

    return { lowStock, expiringSoon };
  }

  listSerials(productId?: string) {
    if (productId) {
      return this.db
        .prepare('SELECT * FROM product_serials WHERE product_id = ? ORDER BY created_at DESC')
        .all(productId);
    }
    return this.db
      .prepare(
        `SELECT ps.*, p.name_ar, p.name_fr, p.sku
         FROM product_serials ps
         JOIN products p ON p.id = ps.product_id
         ORDER BY ps.created_at DESC LIMIT 200`,
      )
      .all();
  }

  applyStockAudit(
    items: Array<{ productId: string; countedQty: number; note?: string }>,
    warehouseId = 'wh-main',
    actor?: { userId?: string; userName?: string },
  ) {
    return runInTransaction(this.db, () => {
      const now = new Date().toISOString();
      const adjustments: Array<{ productId: string; delta: number }> = [];

      for (const item of items) {
        const current = this.db
          .prepare('SELECT quantity FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?')
          .get<{ quantity: number }>(warehouseId, item.productId);
        const currentQty = current?.quantity ?? 0;
        const delta = item.countedQty - currentQty;
        if (delta === 0) continue;

        this.db
          .prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, quantity, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`,
          )
          .run(warehouseId, item.productId, item.countedQty, now);

        const prod = this.db
          .prepare('SELECT wac_cost_dzd FROM products WHERE id = ?')
          .get<{ wac_cost_dzd: number }>(item.productId);

        this.db
          .prepare(
            `INSERT INTO stock_movements (id, product_id, warehouse_id, movement_type, quantity_delta, unit_cost_dzd, reference_type, reference_id, note, created_by, created_at)
             VALUES (?, ?, ?, 'AUDIT_ADJUST', ?, ?, 'AUDIT', ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            item.productId,
            warehouseId,
            delta,
            prod?.wac_cost_dzd ?? 0,
            now,
            item.note ?? 'Stocktaking adjustment',
            actor?.userId ?? null,
            now,
          );
        adjustments.push({ productId: item.productId, delta });
      }

      this.logAudit(actor?.userId, actor?.userName, 'STOCK_AUDIT', 'WAREHOUSE', warehouseId, {
        adjustments,
      });
      return { adjustments };
    });
  }

  listCustomers() {
    return this.db.prepare('SELECT * FROM customers ORDER BY name ASC').all();
  }

  upsertCustomer(input: {
    id?: string;
    name: string;
    phone?: string;
    address?: string;
    isBusiness?: boolean;
    rc?: string;
    nif?: string;
    nis?: string;
    ai?: string;
    creditLimitDzd?: number;
  }) {
    const id = input.id ?? randomUUID();
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT id FROM customers WHERE id = ?').get(id);
    if (existing) {
      this.db
        .prepare(
          `UPDATE customers SET name=?, phone=?, address=?, is_business=?, rc=?, nif=?, nis=?, ai=?, credit_limit_dzd=?, updated_at=? WHERE id=?`,
        )
        .run(
          input.name,
          input.phone ?? '',
          input.address ?? '',
          input.isBusiness ? 1 : 0,
          input.rc ?? '',
          input.nif ?? '',
          input.nis ?? '',
          input.ai ?? '',
          input.creditLimitDzd ?? 0,
          now,
          id,
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO customers (id, name, phone, address, is_business, rc, nif, nis, ai, credit_limit_dzd, balance_dzd, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        )
        .run(
          id,
          input.name,
          input.phone ?? '',
          input.address ?? '',
          input.isBusiness ? 1 : 0,
          input.rc ?? '',
          input.nif ?? '',
          input.nis ?? '',
          input.ai ?? '',
          input.creditLimitDzd ?? 0,
          now,
        );
    }
    return this.db.prepare('SELECT * FROM customers WHERE id = ?').get(id);
  }

  listSuppliers() {
    return this.db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all();
  }

  upsertSupplier(input: {
    id?: string;
    name: string;
    phone?: string;
    address?: string;
    rc?: string;
    nif?: string;
    nis?: string;
    ai?: string;
  }) {
    const id = input.id ?? randomUUID();
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT id FROM suppliers WHERE id = ?').get(id);
    if (existing) {
      this.db
        .prepare(
          `UPDATE suppliers SET name=?, phone=?, address=?, rc=?, nif=?, nis=?, ai=?, updated_at=? WHERE id=?`,
        )
        .run(
          input.name,
          input.phone ?? '',
          input.address ?? '',
          input.rc ?? '',
          input.nif ?? '',
          input.nis ?? '',
          input.ai ?? '',
          now,
          id,
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO suppliers (id, name, phone, address, rc, nif, nis, ai, balance_dzd, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        )
        .run(
          id,
          input.name,
          input.phone ?? '',
          input.address ?? '',
          input.rc ?? '',
          input.nif ?? '',
          input.nis ?? '',
          input.ai ?? '',
          now,
        );
    }
    return this.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  }

  createSalesDocument(req: CreateSaleRequest) {
    if (req.lines.length === 0) {
      throw new Error('Cannot create sales document with zero lines');
    }
    for (const line of req.lines) {
      if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
        throw new Error(`Invalid quantity for product ${line.productName}`);
      }
      if (!Number.isFinite(line.unitPriceHtDzd) || line.unitPriceHtDzd < 0) {
        throw new Error(`Invalid unit price for product ${line.productName}`);
      }
      const disc = line.discountPercent ?? 0;
      if (!Number.isFinite(disc) || disc < 0 || disc > 100) {
        throw new Error(`Invalid discount (${disc}%) for product ${line.productName}`);
      }
    }
    const license = this.getLicenseState();
    if (
      req.paymentMethod === 'INSTALLMENT' &&
      !hasEditionFeature(license.edition, 'installments')
    ) {
      throw new Error('Installments require Easy Pro or Multi-Branch edition');
    }
    if (req.tableId && !hasEditionFeature(license.edition, 'restaurant_tables')) {
      throw new Error('Restaurant table mode requires Easy Pro or Multi-Branch edition');
    }

    return runInTransaction(this.db, () => {
      const company = this.getCompanyProfile();
      const now = new Date().toISOString();
      const branchId = req.branchId ?? 'branch-main';
      const warehouseId = req.warehouseId ?? 'wh-main';
      const customerId = req.customerId ?? 'cust-walkin';
      const cashboxId = req.cashboxId ?? 'cash-main';

      // Prevent overselling stock on inventory-deducting documents
      if (req.docType !== 'DEVIS' && req.docType !== 'AVOIR') {
        const qtyByProd = new Map<string, { name: string; qty: number }>();
        for (const l of req.lines) {
          const prev = qtyByProd.get(l.productId);
          qtyByProd.set(l.productId, { name: l.productName, qty: (prev?.qty ?? 0) + l.quantity });
        }
        for (const [productId, { name, qty }] of qtyByProd.entries()) {
          const prodRow = this.db
            .prepare(
              `SELECT p.is_restaurant_item, COALESCE(ws.quantity, 0) AS qty
               FROM products p
               LEFT JOIN warehouse_stocks ws ON ws.product_id = p.id AND ws.warehouse_id = ?
               WHERE p.id = ?`,
            )
            .get<{ is_restaurant_item: number; qty: number }>(warehouseId, productId);
          if (prodRow && !prodRow.is_restaurant_item && prodRow.qty < qty) {
            throw new Error(`Insufficient stock for "${name}": available ${prodRow.qty}, requested ${qty}`);
          }
        }
      }

      const computed = calculateInvoiceTotals({
        lines: req.lines,
        taxRegime: company.taxRegime,
        paymentMethod: req.paymentMethod,
        documentType: req.docType,
        timbreBrackets: company.timbreBrackets,
        applyStampToPosTicket: req.applyStampToPosTicket ?? false,
      });

      const docId = randomUUID();
      const docNumber = this.nextDocumentNumber(req.docType);
      const isNonInventoryDoc = req.docType === 'DEVIS';

      const paidAmountDzd =
        req.paymentMethod === 'CREDIT'
          ? roundDzd(req.paidAmountDzd ?? 0)
          : req.paymentMethod === 'INSTALLMENT'
            ? roundDzd(req.installmentConfig?.downPaymentDzd ?? 0)
            : roundDzd(req.paidAmountDzd ?? computed.netPayableDzd);

      this.db
        .prepare(
          `INSERT INTO sales_documents (
            id, doc_number, doc_type, branch_id, warehouse_id, customer_id, cashbox_id, shift_id, user_id,
            tax_regime, payment_method, total_ht_dzd, total_discount_dzd, total_tva_dzd,
            timbre_fiscal_dzd, net_payable_dzd, paid_amount_dzd, estimated_profit_dzd,
            amount_in_words_ar, amount_in_words_fr, table_id, status, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CONFIRMED', ?, ?)`,
        )
        .run(
          docId,
          docNumber,
          req.docType,
          branchId,
          warehouseId,
          customerId,
          cashboxId,
          req.shiftId ?? null,
          req.userId ?? null,
          company.taxRegime,
          req.paymentMethod,
          computed.totalHtDzd,
          computed.totalDiscountDzd,
          computed.totalTvaDzd,
          computed.timbreFiscalDzd,
          computed.netPayableDzd,
          paidAmountDzd,
          computed.estimatedProfitDzd,
          computed.amountInWordsAr,
          computed.amountInWordsFr,
          req.tableId ?? null,
          req.notes ?? '',
          now,
        );

      const insertLine = this.db.prepare(
        `INSERT INTO sales_lines (
          id, sales_doc_id, product_id, product_name, unit_name, quantity,
          unit_price_ht_dzd, discount_percent, tva_rate, tva_amount_dzd, total_ttc_dzd,
          wac_cost_dzd, estimated_profit_dzd, serials_json, modifiers_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const line of computed.lines) {
        insertLine.run(
          randomUUID(),
          docId,
          line.productId,
          line.productName,
          line.unitName,
          line.quantity,
          line.unitPriceHtDzd,
          line.discountPercent,
          line.appliedTvaRate,
          line.tvaAmountDzd,
          line.totalTtcDzd,
          line.wacCostDzd,
          line.estimatedProfitDzd,
          JSON.stringify(line.serialNumbers ?? []),
          JSON.stringify(line.modifiers ?? []),
        );

        if (!isNonInventoryDoc) {
          const qtyDelta = req.docType === 'AVOIR' ? line.quantity : -line.quantity;
          this.db
            .prepare(
              `INSERT INTO warehouse_stocks (warehouse_id, product_id, quantity, updated_at)
               VALUES (?, ?, ?, ?)
               ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                 quantity = warehouse_stocks.quantity + excluded.quantity,
                 updated_at = excluded.updated_at`,
            )
            .run(warehouseId, line.productId, qtyDelta, now);

          this.db
            .prepare(
              `INSERT INTO stock_movements (id, product_id, warehouse_id, movement_type, quantity_delta, unit_cost_dzd, reference_type, reference_id, note, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?, 'SALE', ?, ?, ?, ?)`,
            )
            .run(
              randomUUID(),
              line.productId,
              warehouseId,
              req.docType === 'AVOIR' ? 'SALE_RETURN' : 'SALE',
              qtyDelta,
              line.wacCostDzd,
              docId,
              docNumber,
              req.userId ?? null,
              now,
            );

          if (line.serialNumbers && line.serialNumbers.length > 0) {
            const serialStmt = this.db.prepare(
              `UPDATE product_serials SET status = ?, sales_doc_id = ? WHERE serial_number = ?`,
            );
            for (const sn of line.serialNumbers) {
              serialStmt.run(req.docType === 'AVOIR' ? 'RETURNED' : 'SOLD', docId, sn);
            }
          }
        }
      }

      if (!isNonInventoryDoc) {
        if (paidAmountDzd > 0 && req.docType !== 'AVOIR') {
          this.db
            .prepare('UPDATE cashboxes SET balance_dzd = balance_dzd + ? WHERE id = ?')
            .run(paidAmountDzd, cashboxId);
          this.db
            .prepare(
              `INSERT INTO cash_movements (id, cashbox_id, shift_id, direction, amount_dzd, category, reference_type, reference_id, note, created_by, created_at)
               VALUES (?, ?, ?, 'IN', ?, 'SALE_PAYMENT', 'SALE', ?, ?, ?, ?)`,
            )
            .run(
              randomUUID(),
              cashboxId,
              req.shiftId ?? null,
              paidAmountDzd,
              docId,
              `${docNumber} (${req.paymentMethod})`,
              req.userId ?? null,
              now,
            );
        }

        const unpaidDzd = roundDzd(computed.netPayableDzd - paidAmountDzd);
        if (unpaidDzd > 0 && req.docType !== 'AVOIR') {
          this.db
            .prepare('UPDATE customers SET balance_dzd = balance_dzd + ?, updated_at = ? WHERE id = ?')
            .run(unpaidDzd, now, customerId);
        }

        if (req.paymentMethod === 'INSTALLMENT' && req.installmentConfig) {
          const { financedAmountDzd, schedule } = generateInstallmentSchedule({
            totalAmountDzd: computed.netPayableDzd,
            downPaymentDzd: req.installmentConfig.downPaymentDzd,
            installmentCount: req.installmentConfig.installmentCount,
            frequency: req.installmentConfig.frequency,
            startDateIso: req.installmentConfig.startDateIso,
          });
          const planId = randomUUID();
          this.db
            .prepare(
              `INSERT INTO installment_plans (id, sales_doc_id, customer_id, total_amount_dzd, down_payment_dzd, financed_amount_dzd, installment_count, frequency, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
            )
            .run(
              planId,
              docId,
              customerId,
              computed.netPayableDzd,
              req.installmentConfig.downPaymentDzd,
              financedAmountDzd,
              req.installmentConfig.installmentCount,
              req.installmentConfig.frequency,
              now,
            );

          const insertInst = this.db.prepare(
            `INSERT INTO installment_payments (id, plan_id, sequence_number, due_date_iso, amount_dzd, paid_dzd, status)
             VALUES (?, ?, ?, ?, ?, 0, 'PENDING')`,
          );
          for (const item of schedule) {
            insertInst.run(randomUUID(), planId, item.sequenceNumber, item.dueDateIso, item.amountDzd);
          }
        }
      }

      if (req.tableId) {
        this.db
          .prepare(`UPDATE dining_tables SET status = 'FREE', active_cart_json = '[]' WHERE id = ?`)
          .run(req.tableId);
      }

      this.logAudit(req.userId, req.userName, 'CREATE', 'SALES_DOCUMENT', docId, {
        docNumber,
        docType: req.docType,
        netPayableDzd: computed.netPayableDzd,
      });
      this.enqueueSync('SALES_DOCUMENT', docId, 'UPSERT', { docId, docNumber, ...computed });

      return this.getSalesDocumentById(docId);
    });
  }

  getSalesDocumentById(id: string) {
    const doc = this.db
      .prepare(
        `SELECT sd.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address,
                c.is_business AS customer_is_business, c.rc AS customer_rc, c.nif AS customer_nif,
                c.nis AS customer_nis, c.ai AS customer_ai
         FROM sales_documents sd
         LEFT JOIN customers c ON c.id = sd.customer_id
         WHERE sd.id = ?`,
      )
      .get(id);
    if (!doc) return null;
    const lines = this.db
      .prepare('SELECT * FROM sales_lines WHERE sales_doc_id = ?')
      .all(id);
    return { ...doc, lines };
  }

  listSalesDocuments(limit = 50) {
    return this.db
      .prepare(
        `SELECT sd.*, c.name AS customer_name
         FROM sales_documents sd
         LEFT JOIN customers c ON c.id = sd.customer_id
         ORDER BY sd.created_at DESC LIMIT ?`,
      )
      .all(limit);
  }

  createPurchaseDocument(req: CreatePurchaseRequest) {
    if (req.lines.length === 0) {
      throw new Error('Cannot create purchase document with zero lines');
    }

    return runInTransaction(this.db, () => {
      const now = new Date().toISOString();
      const branchId = req.branchId ?? 'branch-main';
      const warehouseId = req.warehouseId ?? 'wh-main';
      const cashboxId = req.cashboxId ?? 'cash-main';
      const docId = randomUUID();
      const docNumber = this.nextDocumentNumber('PURCHASE');

      let totalHt = 0;
      let totalTva = 0;

      for (const line of req.lines) {
        const lineHt = roundDzd(line.quantity * line.unitCostHtDzd);
        const lineTva = roundDzd((lineHt * line.tvaRate) / 100);
        totalHt = roundDzd(totalHt + lineHt);
        totalTva = roundDzd(totalTva + lineTva);
      }
      const netPayable = roundDzd(totalHt + totalTva);
      const paidAmount =
        req.paymentMethod === 'CREDIT' ? roundDzd(req.paidAmountDzd ?? 0) : roundDzd(req.paidAmountDzd ?? netPayable);

      this.db
        .prepare(
          `INSERT INTO purchase_documents (id, doc_number, branch_id, warehouse_id, supplier_id, user_id, payment_method, total_ht_dzd, total_tva_dzd, net_payable_dzd, paid_amount_dzd, notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          docId,
          docNumber,
          branchId,
          warehouseId,
          req.supplierId,
          req.userId ?? null,
          req.paymentMethod,
          totalHt,
          totalTva,
          netPayable,
          paidAmount,
          req.notes ?? '',
          now,
        );

      for (const line of req.lines) {
        const prod = this.db
          .prepare('SELECT wac_cost_dzd FROM products WHERE id = ?')
          .get<{ wac_cost_dzd: number }>(line.productId);
        const stockRow = this.db
          .prepare('SELECT quantity FROM warehouse_stocks WHERE warehouse_id = ? AND product_id = ?')
          .get<{ quantity: number }>(warehouseId, line.productId);

        const currentQty = stockRow?.quantity ?? 0;
        const currentWac = prod?.wac_cost_dzd ?? 0;
        const newWac = calculateNewWac({
          currentQty,
          currentWacDzd: currentWac,
          incomingQty: line.quantity,
          incomingUnitCostDzd: line.unitCostHtDzd,
        });

        const lineTtc = roundDzd(
          line.quantity * line.unitCostHtDzd * (1 + line.tvaRate / 100),
        );

        this.db
          .prepare(
            `INSERT INTO purchase_lines (id, purchase_doc_id, product_id, quantity, unit_cost_ht_dzd, tva_rate, total_ttc_dzd)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(randomUUID(), docId, line.productId, line.quantity, line.unitCostHtDzd, line.tvaRate, lineTtc);

        this.db
          .prepare('UPDATE products SET wac_cost_dzd = ?, updated_at = ? WHERE id = ?')
          .run(newWac, now, line.productId);

        this.db
          .prepare(
            `INSERT INTO warehouse_stocks (warehouse_id, product_id, quantity, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
               quantity = warehouse_stocks.quantity + excluded.quantity,
               updated_at = excluded.updated_at`,
          )
          .run(warehouseId, line.productId, line.quantity, now);

        this.db
          .prepare(
            `INSERT INTO stock_movements (id, product_id, warehouse_id, movement_type, quantity_delta, unit_cost_dzd, reference_type, reference_id, note, created_by, created_at)
             VALUES (?, ?, ?, 'PURCHASE', ?, ?, 'PURCHASE', ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            line.productId,
            warehouseId,
            line.quantity,
            line.unitCostHtDzd,
            docId,
            docNumber,
            req.userId ?? null,
            now,
          );

        if (line.serialNumbers && line.serialNumbers.length > 0) {
          const insertSerial = this.db.prepare(
            `INSERT INTO product_serials (id, product_id, warehouse_id, serial_number, status, purchase_doc_id, created_at)
             VALUES (?, ?, ?, ?, 'IN_STOCK', ?, ?)`,
          );
          for (const sn of line.serialNumbers) {
            insertSerial.run(randomUUID(), line.productId, warehouseId, sn, docId, now);
          }
        }

        if (line.batchCode && line.expiryDate) {
          this.db
            .prepare(
              `INSERT INTO stock_batches (id, product_id, warehouse_id, batch_code, expiry_date, quantity, unit_cost_dzd, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              randomUUID(),
              line.productId,
              warehouseId,
              line.batchCode,
              line.expiryDate,
              line.quantity,
              line.unitCostHtDzd,
              now,
            );
        }
      }

      if (paidAmount > 0) {
        this.db
          .prepare('UPDATE cashboxes SET balance_dzd = balance_dzd - ? WHERE id = ?')
          .run(paidAmount, cashboxId);
        this.db
          .prepare(
            `INSERT INTO cash_movements (id, cashbox_id, direction, amount_dzd, category, reference_type, reference_id, note, created_by, created_at)
             VALUES (?, ?, 'OUT', ?, 'SUPPLIER_PAYMENT', 'PURCHASE', ?, ?, ?, ?)`,
          )
          .run(randomUUID(), cashboxId, paidAmount, docId, docNumber, req.userId ?? null, now);
      }

      const unpaid = roundDzd(netPayable - paidAmount);
      if (unpaid > 0) {
        this.db
          .prepare('UPDATE suppliers SET balance_dzd = balance_dzd + ?, updated_at = ? WHERE id = ?')
          .run(unpaid, now, req.supplierId);
      }

      this.logAudit(req.userId, req.userName, 'CREATE', 'PURCHASE_DOCUMENT', docId, {
        docNumber,
        netPayable,
      });
      this.enqueueSync('PURCHASE_DOCUMENT', docId, 'UPSERT', { docId, docNumber, netPayable });

      return this.db.prepare('SELECT * FROM purchase_documents WHERE id = ?').get(docId);
    });
  }

  listInstallmentPlans() {
    const today = new Date().toISOString().slice(0, 10);
    const plans = this.db
      .prepare(
        `SELECT ip.*, c.name AS customer_name, c.phone AS customer_phone, sd.doc_number
         FROM installment_plans ip
         JOIN customers c ON c.id = ip.customer_id
         JOIN sales_documents sd ON sd.id = ip.sales_doc_id
         ORDER BY ip.created_at DESC`,
      )
      .all<Record<string, unknown>>();

    return plans.map((plan) => {
      const payments = this.db
        .prepare('SELECT * FROM installment_payments WHERE plan_id = ? ORDER BY sequence_number ASC')
        .all<Record<string, unknown>>(String(plan.id))
        .map((p) => ({
          ...p,
          status: evaluateInstallmentStatus(
            {
              amountDzd: Number(p.amount_dzd),
              paidDzd: Number(p.paid_dzd),
              dueDateIso: String(p.due_date_iso),
            },
            today,
          ),
        }));
      return { ...plan, payments };
    });
  }

  payInstallment(
    paymentId: string,
    amountDzd: number,
    cashboxId = 'cash-main',
    actor?: { userId?: string; userName?: string },
  ) {
    if (!Number.isFinite(amountDzd) || amountDzd <= 0) {
      throw new Error('Installment payment amount must be greater than zero');
    }
    return runInTransaction(this.db, () => {
      const row = this.db
        .prepare(
          `SELECT ip_pay.*, ip.customer_id, ip.sales_doc_id
           FROM installment_payments ip_pay
           JOIN installment_plans ip ON ip.id = ip_pay.plan_id
           WHERE ip_pay.id = ?`,
        )
        .get<Record<string, unknown>>(paymentId);

      if (!row) throw new Error('Installment item not found');

      const now = new Date().toISOString();
      const newPaid = roundDzd(Number(row.paid_dzd) + amountDzd);
      const total = Number(row.amount_dzd);
      const newStatus = newPaid >= total ? 'PAID' : 'PARTIAL';

      this.db
        .prepare('UPDATE installment_payments SET paid_dzd = ?, paid_at = ?, status = ? WHERE id = ?')
        .run(newPaid, now, newStatus, paymentId);

      this.db
        .prepare('UPDATE cashboxes SET balance_dzd = balance_dzd + ? WHERE id = ?')
        .run(amountDzd, cashboxId);

      this.db
        .prepare(
          `INSERT INTO cash_movements (id, cashbox_id, direction, amount_dzd, category, reference_type, reference_id, note, created_by, created_at)
           VALUES (?, ?, 'IN', ?, 'INSTALLMENT_COLLECTION', 'INSTALLMENT', ?, 'Installment payment', ?, ?)`,
        )
        .run(randomUUID(), cashboxId, amountDzd, paymentId, actor?.userId ?? null, now);

      this.db
        .prepare('UPDATE customers SET balance_dzd = MAX(0, balance_dzd - ?), updated_at = ? WHERE id = ?')
        .run(amountDzd, now, String(row.customer_id));

      this.logAudit(actor?.userId, actor?.userName, 'PAY_INSTALLMENT', 'INSTALLMENT', paymentId, {
        amountDzd,
        newStatus,
      });

      return this.db.prepare('SELECT * FROM installment_payments WHERE id = ?').get(paymentId);
    });
  }

  getOpenShift(cashboxId = 'cash-main') {
    return (
      this.db
        .prepare(`SELECT * FROM cashbox_shifts WHERE cashbox_id = ? AND status = 'OPEN' LIMIT 1`)
        .get(cashboxId) ?? null
    );
  }

  openShift(cashboxId = 'cash-main', userId = 'user-admin', openingAmountDzd = 0) {
    const existing = this.getOpenShift(cashboxId);
    if (existing) return existing;

    const id = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO cashbox_shifts (id, cashbox_id, user_id, opened_at, opening_amount_dzd, expected_closing_dzd, status)
         VALUES (?, ?, ?, ?, ?, ?, 'OPEN')`,
      )
      .run(id, cashboxId, userId, now, openingAmountDzd, openingAmountDzd);
    return this.db.prepare('SELECT * FROM cashbox_shifts WHERE id = ?').get(id);
  }

  closeShift(shiftId: string, countedClosingDzd: number, actor?: { userId?: string; userName?: string }) {
    return runInTransaction(this.db, () => {
      const shift = this.db
        .prepare('SELECT * FROM cashbox_shifts WHERE id = ?')
        .get<Record<string, unknown>>(shiftId);
      if (!shift) throw new Error('Shift not found');

      const movs = this.db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN direction = 'IN' THEN amount_dzd ELSE 0 END), 0) AS total_in,
             COALESCE(SUM(CASE WHEN direction = 'OUT' THEN amount_dzd ELSE 0 END), 0) AS total_out
           FROM cash_movements WHERE shift_id = ?`,
        )
        .get<{ total_in: number; total_out: number }>(shiftId);

      const expected = roundDzd(
        Number(shift.opening_amount_dzd) + (movs?.total_in ?? 0) - (movs?.total_out ?? 0),
      );
      const variance = roundDzd(countedClosingDzd - expected);
      const now = new Date().toISOString();

      this.db
        .prepare(
          `UPDATE cashbox_shifts SET closed_at = ?, expected_closing_dzd = ?, counted_closing_dzd = ?, variance_dzd = ?, status = 'CLOSED' WHERE id = ?`,
        )
        .run(now, expected, countedClosingDzd, variance, shiftId);

      this.logAudit(actor?.userId, actor?.userName, 'CLOSE_SHIFT', 'SHIFT', shiftId, {
        expected,
        countedClosingDzd,
        variance,
      });
      return this.db.prepare('SELECT * FROM cashbox_shifts WHERE id = ?').get(shiftId);
    });
  }

  recordExpense(
    input: { branchId?: string; cashboxId?: string; category: string; amountDzd: number; description: string },
    actor?: { userId?: string; userName?: string },
  ) {
    if (!Number.isFinite(input.amountDzd) || input.amountDzd <= 0) {
      throw new Error('Expense amount must be greater than zero');
    }
    return runInTransaction(this.db, () => {
      const id = randomUUID();
      const now = new Date().toISOString();
      const branchId = input.branchId ?? 'branch-main';
      const cashboxId = input.cashboxId ?? 'cash-main';

      this.db
        .prepare(
          `INSERT INTO expenses (id, branch_id, cashbox_id, category, amount_dzd, description, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(id, branchId, cashboxId, input.category, input.amountDzd, input.description, actor?.userId ?? null, now);

      this.db
        .prepare('UPDATE cashboxes SET balance_dzd = balance_dzd - ? WHERE id = ?')
        .run(input.amountDzd, cashboxId);

      this.db
        .prepare(
          `INSERT INTO cash_movements (id, cashbox_id, direction, amount_dzd, category, reference_type, reference_id, note, created_by, created_at)
           VALUES (?, ?, 'OUT', ?, ?, 'EXPENSE', ?, ?, ?, ?)`,
        )
        .run(randomUUID(), cashboxId, input.amountDzd, input.category, id, input.description, actor?.userId ?? null, now);

      this.logAudit(actor?.userId, actor?.userName, 'CREATE_EXPENSE', 'EXPENSE', id, input);
      return this.db.prepare('SELECT * FROM expenses WHERE id = ?').get(id);
    });
  }

  listExpensesAndCashMovements() {
    const expenses = this.db.prepare('SELECT * FROM expenses ORDER BY created_at DESC LIMIT 100').all();
    const movements = this.db
      .prepare('SELECT * FROM cash_movements ORDER BY created_at DESC LIMIT 100')
      .all();
    const cashboxes = this.db.prepare('SELECT * FROM cashboxes').all();
    return { expenses, movements, cashboxes };
  }

  listDiningTables() {
    return this.db.prepare('SELECT * FROM dining_tables ORDER BY table_number ASC').all();
  }

  updateDiningTable(id: string, status: 'FREE' | 'OCCUPIED' | 'RESERVED', activeCartJson?: string) {
    this.db
      .prepare('UPDATE dining_tables SET status = ?, active_cart_json = COALESCE(?, active_cart_json) WHERE id = ?')
      .run(status, activeCartJson ?? null, id);
    return this.db.prepare('SELECT * FROM dining_tables WHERE id = ?').get(id);
  }

  listTemplates(): InvoiceTemplate[] {
    const rows = this.db
      .prepare('SELECT * FROM invoice_templates ORDER BY is_default DESC, name ASC')
      .all<Record<string, unknown>>();
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      format: r.format as InvoiceTemplate['format'],
      language: r.language as InvoiceTemplate['language'],
      elements: JSON.parse(String(r.elements_json)),
      isDefault: Boolean(r.is_default),
    }));
  }

  saveTemplate(tpl: InvoiceTemplate) {
    const now = new Date().toISOString();
    const existing = this.db.prepare('SELECT id FROM invoice_templates WHERE id = ?').get(tpl.id);
    if (existing) {
      this.db
        .prepare(
          `UPDATE invoice_templates SET name=?, format=?, language=?, elements_json=?, is_default=?, updated_at=? WHERE id=?`,
        )
        .run(tpl.name, tpl.format, tpl.language, JSON.stringify(tpl.elements), tpl.isDefault ? 1 : 0, now, tpl.id);
    } else {
      this.db
        .prepare(
          `INSERT INTO invoice_templates (id, name, format, language, elements_json, is_default, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(tpl.id, tpl.name, tpl.format, tpl.language, JSON.stringify(tpl.elements), tpl.isDefault ? 1 : 0, now);
    }
    return tpl;
  }

  getDashboardSummary() {
    const salesAgg = this.db
      .prepare(
        `SELECT
           COUNT(*) AS invoice_count,
           COALESCE(SUM(net_payable_dzd), 0) AS total_revenue_dzd,
           COALESCE(SUM(total_tva_dzd), 0) AS total_tva_collected_dzd,
           COALESCE(SUM(timbre_fiscal_dzd), 0) AS total_timbre_dzd,
           COALESCE(SUM(estimated_profit_dzd), 0) AS total_profit_dzd
         FROM sales_documents
         WHERE doc_type != 'DEVIS' AND doc_type != 'AVOIR'`,
      )
      .get<Record<string, number>>();

    const purchasesAgg = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(net_payable_dzd), 0) AS total_purchases_dzd,
           COALESCE(SUM(total_tva_dzd), 0) AS total_tva_deductible_dzd
         FROM purchase_documents`,
      )
      .get<Record<string, number>>();

    const expensesAgg = this.db
      .prepare('SELECT COALESCE(SUM(amount_dzd), 0) AS total_expenses_dzd FROM expenses')
      .get<Record<string, number>>();

    const stockValuation = this.db
      .prepare(
        `SELECT COALESCE(SUM(ws.quantity * p.wac_cost_dzd), 0) AS inventory_value_dzd
         FROM warehouse_stocks ws
         JOIN products p ON p.id = ws.product_id`,
      )
      .get<Record<string, number>>();

    const cashboxTotal = this.db
      .prepare('SELECT COALESCE(SUM(balance_dzd), 0) AS cashbox_balance_dzd FROM cashboxes')
      .get<Record<string, number>>();

    const pendingSync = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM sync_outbox WHERE synced = 0')
      .get<{ cnt: number }>();

    const alerts = this.listStockAlerts();

    return {
      invoiceCount: salesAgg?.invoice_count ?? 0,
      totalRevenueDzd: roundDzd(salesAgg?.total_revenue_dzd ?? 0),
      totalTvaCollectedDzd: roundDzd(salesAgg?.total_tva_collected_dzd ?? 0),
      totalTvaDeductibleDzd: roundDzd(purchasesAgg?.total_tva_deductible_dzd ?? 0),
      netTvaPayableDzd: roundDzd(
        (salesAgg?.total_tva_collected_dzd ?? 0) - (purchasesAgg?.total_tva_deductible_dzd ?? 0),
      ),
      totalTimbreDzd: roundDzd(salesAgg?.total_timbre_dzd ?? 0),
      grossProfitDzd: roundDzd(salesAgg?.total_profit_dzd ?? 0),
      totalExpensesDzd: roundDzd(expensesAgg?.total_expenses_dzd ?? 0),
      netProfitDzd: roundDzd(
        (salesAgg?.total_profit_dzd ?? 0) - (expensesAgg?.total_expenses_dzd ?? 0),
      ),
      inventoryValueDzd: roundDzd(stockValuation?.inventory_value_dzd ?? 0),
      cashboxBalanceDzd: roundDzd(cashboxTotal?.cashbox_balance_dzd ?? 0),
      lowStockCount: alerts.lowStock.length,
      expiringBatchCount: alerts.expiringSoon.length,
      pendingSyncCount: pendingSync?.cnt ?? 0,
    };
  }

  listAuditLogs(limit = 100) {
    return this.db
      .prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?')
      .all(limit);
  }

  getOwnerMonitorSnapshot() {
    const recentSales = this.db
      .prepare(
        `SELECT s.id, s.doc_number, s.doc_type, s.payment_method, s.net_payable_dzd, s.estimated_profit_dzd,
                s.created_at, s.user_id, COALESCE(u.full_name, u.username, 'Unknown') AS user_name,
                COALESCE(c.name, 'Walk-in') AS customer_name
         FROM sales_documents s
         LEFT JOIN users u ON u.id = s.user_id
         LEFT JOIN customers c ON c.id = s.customer_id
         ORDER BY s.created_at DESC
         LIMIT 20`,
      )
      .all<Record<string, unknown>>();

    const openShifts = this.db
      .prepare(
        `SELECT sh.id, sh.cashbox_id, sh.user_id, COALESCE(u.full_name, u.username, 'Unknown') AS user_name,
                sh.opened_at, sh.opening_amount_dzd, sh.status
         FROM cashbox_shifts sh
         LEFT JOIN users u ON u.id = sh.user_id
         WHERE sh.status = 'OPEN'
         ORDER BY sh.opened_at DESC`,
      )
      .all<Record<string, unknown>>();

    const revenueByEmployee = this.db
      .prepare(
        `SELECT COALESCE(s.user_id, 'unknown') AS user_id,
                COALESCE(u.full_name, u.username, 'Unknown') AS user_name,
                COUNT(s.id) AS sales_count,
                COALESCE(SUM(s.net_payable_dzd), 0) AS revenue_dzd,
                COALESCE(SUM(s.estimated_profit_dzd), 0) AS profit_dzd
         FROM sales_documents s
         LEFT JOIN users u ON u.id = s.user_id
         WHERE s.doc_type != 'DEVIS' AND s.doc_type != 'AVOIR'
         GROUP BY s.user_id, u.full_name, u.username
         ORDER BY revenue_dzd DESC`,
      )
      .all<Record<string, unknown>>();

    const recentStockMovements = this.db
      .prepare(
        `SELECT sm.id, sm.product_id, COALESCE(p.name_fr, p.name_ar, sm.product_id) AS product_name,
                sm.movement_type, sm.quantity_delta, sm.reference_type, sm.note, sm.created_at,
                COALESCE(u.full_name, u.username, 'System') AS user_name
         FROM stock_movements sm
         LEFT JOIN products p ON p.id = sm.product_id
         LEFT JOIN users u ON u.id = sm.created_by
         ORDER BY sm.created_at DESC
         LIMIT 20`,
      )
      .all<Record<string, unknown>>();

    return {
      serverTime: new Date().toISOString(),
      recentSales,
      openShifts,
      revenueByEmployee,
      recentStockMovements,
    };
  }

  getPendingSyncOutbox(limit = 50) {
    return this.db
      .prepare('SELECT * FROM sync_outbox WHERE synced = 0 ORDER BY created_at ASC LIMIT ?')
      .all(limit);
  }

  markOutboxSynced(ids: string[]) {
    if (ids.length === 0) return { updated: 0 };
    const now = new Date().toISOString();
    const stmt = this.db.prepare('UPDATE sync_outbox SET synced = 1, synced_at = ? WHERE id = ?');
    for (const id of ids) {
      stmt.run(now, id);
    }
    return { updated: ids.length };
  }
}

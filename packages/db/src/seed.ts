import {
  AppEdition,
  createAllPermissions,
  DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
  generateLicenseKey,
  PERMISSION_PRESETS,
} from '@sahl/shared';
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { SqliteConnection } from './client.js';
import { SCHEMA_SQL } from './schema.sql.js';

export function hashSecret(secret: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(secret, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifySecret(secret: string, storedHash: string): { valid: boolean; needsRehash: boolean } {
  if (!storedHash) return { valid: false, needsRehash: false };
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, hashHex] = parts;
    const derived = scryptSync(secret, salt, 32);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return { valid: false, needsRehash: false };
    return { valid: timingSafeEqual(derived, storedBuf), needsRehash: false };
  }
  // Legacy SHA-256 fallback (auto-upgraded on successful login)
  const legacy = createHash('sha256').update(`sahl-dz:${secret}`).digest('hex');
  const a = Buffer.from(legacy, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return { valid: false, needsRehash: false };
  const valid = timingSafeEqual(a, b);
  return { valid, needsRehash: valid };
}

export function ensureDatabaseMigrations(db: SqliteConnection): void {
  db.exec(SCHEMA_SQL);
  const cols = db
    .prepare(`PRAGMA table_info(users)`)
    .all<{ name: string }>()
    .map((c) => c.name);

  if (!cols.includes('is_owner')) {
    db.exec(`ALTER TABLE users ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0`);
    db.exec(`UPDATE users SET is_owner = 1 WHERE role = 'ADMIN'`);
  }
  if (!cols.includes('permissions_json')) {
    db.exec(`ALTER TABLE users ADD COLUMN permissions_json TEXT NOT NULL DEFAULT '{}'`);
    db.prepare(`UPDATE users SET permissions_json = ? WHERE is_owner = 1 OR role = 'ADMIN'`).run(
      JSON.stringify(createAllPermissions()),
    );
    db.prepare(`UPDATE users SET permissions_json = ? WHERE role = 'CASHIER' AND permissions_json = '{}'`).run(
      JSON.stringify(PERMISSION_PRESETS.CASHIER),
    );
    db.prepare(`UPDATE users SET permissions_json = ? WHERE role = 'WAREHOUSE' AND permissions_json = '{}'`).run(
      JSON.stringify(PERMISSION_PRESETS.STOCK_MANAGER),
    );
    db.prepare(`UPDATE users SET permissions_json = ? WHERE role = 'MANAGER' AND permissions_json = '{}'`).run(
      JSON.stringify(PERMISSION_PRESETS.MANAGER),
    );
  }
}

export function initializeAndSeedDatabase(db: SqliteConnection): void {
  ensureDatabaseMigrations(db);

  const existingCompany = db
    .prepare('SELECT id FROM company_profiles LIMIT 1')
    .get<{ id: string }>();

  if (existingCompany) {
    return;
  }

  const now = new Date().toISOString();
  const branchId = 'branch-main';
  const warehouseId = 'wh-main';
  const cashboxId = 'cash-main';

  db.prepare(
    `INSERT INTO company_profiles (
      id, business_name, legal_form, capital_social_dzd, address, wilaya, phone, email,
      rc, nif, nis, ai, tax_regime, default_currency, timbre_brackets_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    'company-default',
    'مؤسسة النور للتجارة والتوزيع / EURL El-Nour Distribution',
    'EURL',
    1000000,
    'Rue Didouche Mourad, N° 42',
    'Alger',
    '0550 12 34 56',
    'contact@elnour-dz.com',
    '16/00-0987654B22',
    '002216098765432',
    '002216010004321',
    '16014589012',
    'REEL',
    'DZD',
    JSON.stringify(DEFAULT_ALGERIAN_TIMBRE_BRACKETS),
    now,
  );

  db.prepare(
    `INSERT INTO branches (id, name, code, address, phone, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  ).run(branchId, 'الفرع الرئيسي — الجزائر', 'ALG-01', 'Alger Centre', '0550 12 34 56', now);

  db.prepare(
    `INSERT INTO warehouses (id, branch_id, name, is_default, created_at)
     VALUES (?, ?, ?, 1, ?)`,
  ).run(warehouseId, branchId, 'المخزن المركزي / Dépôt Principal', now);

  db.prepare(
    `INSERT INTO cashboxes (id, branch_id, name, balance_dzd, is_default)
     VALUES (?, ?, ?, ?, 1)`,
  ).run(cashboxId, branchId, 'الصندوق الرئيسي / Caisse Principale', 25000);

  db.prepare(
    `INSERT INTO users (id, username, full_name, role, is_owner, permissions_json, pin_hash, password_hash, branch_id, active, created_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, 1, ?)`,
  ).run(
    'user-admin',
    'admin',
    'مول المحل / Propriétaire',
    'ADMIN',
    JSON.stringify(createAllPermissions()),
    hashSecret('1234'),
    hashSecret('admin123'),
    branchId,
    now,
  );

  db.prepare(
    `INSERT INTO users (id, username, full_name, role, is_owner, permissions_json, pin_hash, password_hash, branch_id, active, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 1, ?)`,
  ).run(
    'user-cashier',
    'cashier',
    'أمين الصندوق / Caissier 1',
    'CASHIER',
    JSON.stringify(PERMISSION_PRESETS.CASHIER),
    hashSecret('0000'),
    hashSecret('cashier123'),
    branchId,
    now,
  );

  const categories = [
    { id: 'cat-elec', ar: 'إلكترونيات وهواتف', fr: 'Électronique & Téléphonie', color: '#0ea5e9' },
    { id: 'cat-food', ar: 'مواد غذائية ومشروبات', fr: 'Alimentation & Boissons', color: '#10b981' },
    { id: 'cat-rest', ar: 'المطعم والقهوة', fr: 'Restauration & Café', color: '#f59e0b' },
  ];

  const insertCat = db.prepare(
    `INSERT INTO categories (id, name_ar, name_fr, color, created_at) VALUES (?, ?, ?, ?, ?)`,
  );
  for (const c of categories) {
    insertCat.run(c.id, c.ar, c.fr, c.color, now);
  }

  const sampleProducts = [
    {
      id: 'prod-1',
      sku: 'PHN-A55',
      barcode: '8806095450011',
      nameAr: 'هاتف سامسونج A55 5G',
      nameFr: 'Samsung Galaxy A55 5G',
      cat: 'cat-elec',
      unit: 'قطعة / pcs',
      wac: 54000,
      retail: 63500,
      semi: 61000,
      whole: 58500,
      tva: 19,
      serial: 1,
      expiry: 0,
      rest: 0,
      qty: 6,
    },
    {
      id: 'prod-2',
      sku: 'ACC-CHG-25',
      barcode: '6130123456789',
      nameAr: 'شاحن سريع 25 واط أصلي',
      nameFr: 'Chargeur Rapide 25W Original',
      cat: 'cat-elec',
      unit: 'قطعة / pcs',
      wac: 1450,
      retail: 2400,
      semi: 2100,
      whole: 1850,
      tva: 19,
      serial: 0,
      expiry: 0,
      rest: 0,
      qty: 42,
    },
    {
      id: 'prod-3',
      sku: 'FOOD-OLV-1L',
      barcode: '6130987654321',
      nameAr: 'زيت زيتون بكر ممتاز 1 لتر',
      nameFr: 'Huile d’Olive Vierge Extra 1L',
      cat: 'cat-food',
      unit: 'قارورة / btl',
      wac: 950,
      retail: 1350,
      semi: 1250,
      whole: 1150,
      tva: 9,
      serial: 0,
      expiry: 1,
      rest: 0,
      qty: 30,
    },
    {
      id: 'prod-4',
      sku: 'REST-PIZZA-M',
      barcode: '2000000000041',
      nameAr: 'بيتزا مارغريتا',
      nameFr: 'Pizza Margherita',
      cat: 'cat-rest',
      unit: 'طبق / plat',
      wac: 220,
      retail: 650,
      semi: 650,
      whole: 650,
      tva: 9,
      serial: 0,
      expiry: 0,
      rest: 1,
      qty: 100,
    },
  ];

  const insertProd = db.prepare(
    `INSERT INTO products (
      id, sku, barcode, name_ar, name_fr, category_id, unit_name, wac_cost_dzd,
      retail_price_dzd, semi_wholesale_price_dzd, wholesale_price_dzd, tva_rate,
      track_serial, track_expiry, min_stock, is_restaurant_item, modifiers_json, active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
  );
  const insertStock = db.prepare(
    `INSERT INTO warehouse_stocks (warehouse_id, product_id, quantity, updated_at) VALUES (?, ?, ?, ?)`,
  );

  for (const p of sampleProducts) {
    const mods = p.rest
      ? JSON.stringify([
          { name: 'Extra Fromage / جبن إضافي', priceDzd: 150 },
          { name: 'Grande Taille / حجم كبير', priceDzd: 250 },
        ])
      : '[]';
    insertProd.run(
      p.id,
      p.sku,
      p.barcode,
      p.nameAr,
      p.nameFr,
      p.cat,
      p.unit,
      p.wac,
      p.retail,
      p.semi,
      p.whole,
      p.tva,
      p.serial,
      p.expiry,
      5,
      p.rest,
      mods,
      now,
    );
    insertStock.run(warehouseId, p.id, p.qty, now);
  }

  // Seed IMEIs for prod-1
  const insertSerial = db.prepare(
    `INSERT INTO product_serials (id, product_id, warehouse_id, serial_number, status, created_at)
     VALUES (?, ?, ?, ?, 'IN_STOCK', ?)`,
  );
  for (let i = 1; i <= 6; i++) {
    insertSerial.run(`ser-${i}`, 'prod-1', warehouseId, `3598761000000${i}`, now);
  }

  // Seed expiry batch for prod-3
  db.prepare(
    `INSERT INTO stock_batches (id, product_id, warehouse_id, batch_code, expiry_date, quantity, unit_cost_dzd, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run('batch-1', 'prod-3', warehouseId, 'LOT-2026-A', '2027-06-30', 30, 950, now);

  // Seed default customers & supplier
  db.prepare(
    `INSERT INTO customers (id, name, phone, address, is_business, rc, nif, nis, ai, credit_limit_dzd, balance_dzd, updated_at)
     VALUES (?, ?, ?, ?, 0, '', '', '', '', 0, 0, ?)`,
  ).run('cust-walkin', 'عميل نقدي عابر / Client Comptoir', '', '', now);

  db.prepare(
    `INSERT INTO customers (id, name, phone, address, is_business, rc, nif, nis, ai, credit_limit_dzd, balance_dzd, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, 500000, 0, ?)`,
  ).run(
    'cust-b2b-1',
    'SARL Atlas Tech',
    '021 65 44 11',
    'Hydra, Alger',
    '16/00-1122334B20',
    '002016112233445',
    '002016020001122',
    '16021122334',
    now,
  );

  db.prepare(
    `INSERT INTO suppliers (id, name, phone, address, rc, nif, nis, ai, balance_dzd, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    'sup-1',
    'مؤسسة الاستيراد الوطنية / Importateur Global DZ',
    '0551 99 88 77',
    'Zone Industrielle Rouiba, Alger',
    '16/00-5566778B19',
    '001916556677889',
    '001916050005566',
    '16055566778',
    now,
  );

  // Seed Restaurant Tables
  const insertTable = db.prepare(
    `INSERT INTO dining_tables (id, branch_id, zone_name, table_number, seats, status)
     VALUES (?, ?, ?, ?, ?, 'FREE')`,
  );
  for (let i = 1; i <= 6; i++) {
    insertTable.run(`tbl-${i}`, branchId, i <= 4 ? 'القاعة الرئيسية / Salle' : 'التراس / Terrasse', `T-${i}`, 4);
  }

  // Seed Default Invoice Templates (A4 + Thermal 80mm)
  const defaultA4Elements = [
    { id: 'el-logo', type: 'COMPANY_HEADER', label: 'ترويسة المؤسسة / En-tête Société', x: 0, y: 0, width: 100, height: 15, fontSize: 14, align: 'right', visible: true },
    { id: 'el-legal', type: 'LEGAL_IDS', label: 'المعرفات القانونية RC / NIF / NIS / AI', x: 0, y: 16, width: 50, height: 12, fontSize: 10, align: 'left', visible: true },
    { id: 'el-cust', type: 'CUSTOMER_INFO', label: 'بيانات الزبون / Client', x: 52, y: 16, width: 48, height: 12, fontSize: 11, align: 'right', visible: true },
    { id: 'el-items', type: 'ITEMS_TABLE', label: 'جدول الأصناف / Tableau Articles', x: 0, y: 30, width: 100, height: 40, fontSize: 11, align: 'right', visible: true },
    { id: 'el-totals', type: 'TOTALS', label: 'الإجماليات والضريبة والطابع / Totaux & Timbre', x: 55, y: 72, width: 45, height: 15, fontSize: 12, align: 'right', visible: true },
    { id: 'el-tafqit', type: 'TAFQIT', label: 'المبلغ بالحروف / Arrêtée à la somme de', x: 0, y: 88, width: 100, height: 6, fontSize: 11, align: 'right', visible: true },
    { id: 'el-sign', type: 'SIGNATURE', label: 'الختم والإمضاء / Cachet & Signature', x: 0, y: 94, width: 100, height: 6, fontSize: 10, align: 'left', visible: true },
  ];

  db.prepare(
    `INSERT INTO invoice_templates (id, name, format, language, elements_json, is_default, updated_at)
     VALUES (?, ?, 'A4', 'bilingual', ?, 1, ?)`,
  ).run(
    'tpl-a4-default',
    'فاتورة جزائرية رسمية A4 / Facture DZ Standard',
    JSON.stringify(defaultA4Elements),
    now,
  );

  db.prepare(
    `INSERT INTO invoice_templates (id, name, format, language, elements_json, is_default, updated_at)
     VALUES (?, ?, 'THERMAL_80MM', 'bilingual', ?, 1, ?)`,
  ).run(
    'tpl-80mm-default',
    'وصل كاشير 80 ملم / Ticket Caisse 80mm',
    JSON.stringify(defaultA4Elements.filter((e) => e.type !== 'SIGNATURE')),
    now,
  );

  // Record default license state
  const envEd = (process.env.SAHL_EDITION ?? 'PRO').toUpperCase();
  const initialEdition: AppEdition =
    envEd === 'STARTER' || envEd === 'PRO' || envEd === 'ENTERPRISE' ? envEd : 'PRO';
  db.prepare(
    `INSERT INTO license_state (id, edition, license_key, activated_at, updated_at)
     VALUES ('default', ?, ?, ?, ?)`,
  ).run(initialEdition, generateLicenseKey(initialEdition, 'DZ01'), now, now);

  // Record seed audit
  db.prepare(
    `INSERT INTO audit_logs (id, user_id, user_name, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, 'user-admin', 'System', 'INIT_DATABASE', 'SYSTEM', 'company-default', ?, ?)`,
  ).run(randomUUID(), JSON.stringify({ message: 'Database initialized with Algerian defaults' }), now);
}

export function initializeCleanDatabase(db: SqliteConnection): void {
  ensureDatabaseMigrations(db);

  const existingCompany = db
    .prepare('SELECT id FROM company_profiles LIMIT 1')
    .get<{ id: string }>();

  if (existingCompany) {
    return;
  }

  const now = new Date().toISOString();
  const branchId = 'branch-main';
  const warehouseId = 'wh-main';
  const cashboxId = 'cash-main';

  db.prepare(
    `INSERT INTO company_profiles (
      id, business_name, legal_form, capital_social_dzd, address, wilaya, phone, email,
      rc, nif, nis, ai, tax_regime, default_currency, timbre_brackets_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    'company-default',
    '',
    'EURL',
    0,
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    'REEL',
    'DZD',
    JSON.stringify(DEFAULT_ALGERIAN_TIMBRE_BRACKETS),
    now,
  );

  db.prepare(
    `INSERT INTO branches (id, name, code, address, phone, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
  ).run(branchId, 'الفرع الرئيسي / Principal', 'MAIN-01', '', '', now);

  db.prepare(
    `INSERT INTO warehouses (id, branch_id, name, is_default, created_at)
     VALUES (?, ?, ?, 1, ?)`,
  ).run(warehouseId, branchId, 'المخزن الرئيسي / Dépôt Principal', now);

  db.prepare(
    `INSERT INTO cashboxes (id, branch_id, name, balance_dzd, is_default)
     VALUES (?, ?, ?, ?, 1)`,
  ).run(cashboxId, branchId, 'الصندوق الرئيسي / Caisse Principale', 0);

  db.prepare(
    `INSERT INTO customers (id, name, phone, address, is_business, rc, nif, nis, ai, credit_limit_dzd, balance_dzd, updated_at)
     VALUES (?, ?, ?, ?, 0, '', '', '', '', 0, 0, ?)`,
  ).run('cust-walkin', 'عميل نقدي عابر / Client Comptoir', '', '', now);

  const defaultA4Elements = [
    { id: 'el-logo', type: 'COMPANY_HEADER', label: 'ترويسة المؤسسة / En-tête Société', x: 0, y: 0, width: 100, height: 15, fontSize: 14, align: 'right', visible: true },
    { id: 'el-legal', type: 'LEGAL_IDS', label: 'المعرفات القانونية RC / NIF / NIS / AI', x: 0, y: 16, width: 50, height: 12, fontSize: 10, align: 'left', visible: true },
    { id: 'el-cust', type: 'CUSTOMER_INFO', label: 'بيانات الزبون / Client', x: 52, y: 16, width: 48, height: 12, fontSize: 11, align: 'right', visible: true },
    { id: 'el-items', type: 'ITEMS_TABLE', label: 'جدول الأصناف / Tableau Articles', x: 0, y: 30, width: 100, height: 40, fontSize: 11, align: 'right', visible: true },
    { id: 'el-totals', type: 'TOTALS', label: 'الإجماليات والضريبة والطابع / Totaux & Timbre', x: 55, y: 72, width: 45, height: 15, fontSize: 12, align: 'right', visible: true },
    { id: 'el-tafqit', type: 'TAFQIT', label: 'المبلغ بالحروف / Arrêtée à la somme de', x: 0, y: 88, width: 100, height: 6, fontSize: 11, align: 'right', visible: true },
    { id: 'el-sign', type: 'SIGNATURE', label: 'الختم والإمضاء / Cachet & Signature', x: 0, y: 94, width: 100, height: 6, fontSize: 10, align: 'left', visible: true },
  ];

  db.prepare(
    `INSERT INTO invoice_templates (id, name, format, language, elements_json, is_default, updated_at)
     VALUES (?, ?, 'A4', 'bilingual', ?, 1, ?)`,
  ).run(
    'tpl-a4-default',
    'فاتورة جزائرية رسمية A4 / Facture DZ Standard',
    JSON.stringify(defaultA4Elements),
    now,
  );

  db.prepare(
    `INSERT INTO invoice_templates (id, name, format, language, elements_json, is_default, updated_at)
     VALUES (?, ?, 'THERMAL_80MM', 'bilingual', ?, 1, ?)`,
  ).run(
    'tpl-80mm-default',
    'وصل كاشير 80 ملم / Ticket Caisse 80mm',
    JSON.stringify(defaultA4Elements.filter((e) => e.type !== 'SIGNATURE')),
    now,
  );

  db.prepare(
    `INSERT INTO license_state (id, edition, license_key, activated_at, updated_at)
     VALUES ('default', 'STARTER', '', '', ?)`,
  ).run(now);
}

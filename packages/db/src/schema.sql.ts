export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS company_profiles (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  legal_form TEXT NOT NULL DEFAULT 'Personne Physique',
  capital_social_dzd REAL NOT NULL DEFAULT 0,
  address TEXT NOT NULL DEFAULT '',
  wilaya TEXT NOT NULL DEFAULT 'Alger',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  rc TEXT NOT NULL DEFAULT '',
  nif TEXT NOT NULL DEFAULT '',
  nis TEXT NOT NULL DEFAULT '',
  ai TEXT NOT NULL DEFAULT '',
  tax_regime TEXT NOT NULL DEFAULT 'REEL',
  default_currency TEXT NOT NULL DEFAULT 'DZD',
  timbre_brackets_json TEXT NOT NULL,
  logo_data_url TEXT DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS warehouses (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  is_owner INTEGER NOT NULL DEFAULT 0,
  permissions_json TEXT NOT NULL DEFAULT '{}',
  pin_hash TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#10b981',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT,
  name_ar TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id),
  unit_name TEXT NOT NULL DEFAULT 'pcs',
  wac_cost_dzd REAL NOT NULL DEFAULT 0,
  retail_price_dzd REAL NOT NULL DEFAULT 0,
  semi_wholesale_price_dzd REAL NOT NULL DEFAULT 0,
  wholesale_price_dzd REAL NOT NULL DEFAULT 0,
  tva_rate INTEGER NOT NULL DEFAULT 19,
  track_serial INTEGER NOT NULL DEFAULT 0,
  track_expiry INTEGER NOT NULL DEFAULT 0,
  min_stock REAL NOT NULL DEFAULT 5,
  is_restaurant_item INTEGER NOT NULL DEFAULT 0,
  modifiers_json TEXT DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);

CREATE TABLE IF NOT EXISTS warehouse_stocks (
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (warehouse_id, product_id)
);

CREATE TABLE IF NOT EXISTS stock_batches (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  batch_code TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  unit_cost_dzd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_serials (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  serial_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'IN_STOCK',
  purchase_doc_id TEXT,
  sales_doc_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_movements (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  movement_type TEXT NOT NULL,
  quantity_delta REAL NOT NULL,
  unit_cost_dzd REAL NOT NULL DEFAULT 0,
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  note TEXT DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  is_business INTEGER NOT NULL DEFAULT 0,
  rc TEXT DEFAULT '',
  nif TEXT DEFAULT '',
  nis TEXT DEFAULT '',
  ai TEXT DEFAULT '',
  credit_limit_dzd REAL NOT NULL DEFAULT 0,
  balance_dzd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  rc TEXT DEFAULT '',
  nif TEXT DEFAULT '',
  nis TEXT DEFAULT '',
  ai TEXT DEFAULT '',
  balance_dzd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sequential_counters (
  counter_key TEXT PRIMARY KEY,
  fiscal_year INTEGER NOT NULL,
  last_number INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cashboxes (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  name TEXT NOT NULL,
  balance_dzd REAL NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS cashbox_shifts (
  id TEXT PRIMARY KEY,
  cashbox_id TEXT NOT NULL REFERENCES cashboxes(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  opened_at TEXT NOT NULL,
  closed_at TEXT,
  opening_amount_dzd REAL NOT NULL DEFAULT 0,
  expected_closing_dzd REAL NOT NULL DEFAULT 0,
  counted_closing_dzd REAL,
  variance_dzd REAL,
  status TEXT NOT NULL DEFAULT 'OPEN'
);

CREATE TABLE IF NOT EXISTS sales_documents (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  doc_type TEXT NOT NULL,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  customer_id TEXT REFERENCES customers(id),
  cashbox_id TEXT REFERENCES cashboxes(id),
  shift_id TEXT REFERENCES cashbox_shifts(id),
  user_id TEXT REFERENCES users(id),
  tax_regime TEXT NOT NULL,
  payment_method TEXT NOT NULL,
  total_ht_dzd REAL NOT NULL,
  total_discount_dzd REAL NOT NULL DEFAULT 0,
  total_tva_dzd REAL NOT NULL,
  timbre_fiscal_dzd REAL NOT NULL DEFAULT 0,
  net_payable_dzd REAL NOT NULL,
  paid_amount_dzd REAL NOT NULL DEFAULT 0,
  estimated_profit_dzd REAL NOT NULL DEFAULT 0,
  amount_in_words_ar TEXT NOT NULL,
  amount_in_words_fr TEXT NOT NULL,
  table_id TEXT,
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sales_lines (
  id TEXT PRIMARY KEY,
  sales_doc_id TEXT NOT NULL REFERENCES sales_documents(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  product_name TEXT NOT NULL,
  unit_name TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit_price_ht_dzd REAL NOT NULL,
  discount_percent REAL NOT NULL DEFAULT 0,
  tva_rate INTEGER NOT NULL DEFAULT 0,
  tva_amount_dzd REAL NOT NULL DEFAULT 0,
  total_ttc_dzd REAL NOT NULL,
  wac_cost_dzd REAL NOT NULL DEFAULT 0,
  estimated_profit_dzd REAL NOT NULL DEFAULT 0,
  serials_json TEXT DEFAULT '[]',
  modifiers_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS purchase_documents (
  id TEXT PRIMARY KEY,
  doc_number TEXT NOT NULL UNIQUE,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  user_id TEXT REFERENCES users(id),
  payment_method TEXT NOT NULL,
  total_ht_dzd REAL NOT NULL,
  total_tva_dzd REAL NOT NULL,
  net_payable_dzd REAL NOT NULL,
  paid_amount_dzd REAL NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_lines (
  id TEXT PRIMARY KEY,
  purchase_doc_id TEXT NOT NULL REFERENCES purchase_documents(id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity REAL NOT NULL,
  unit_cost_ht_dzd REAL NOT NULL,
  tva_rate INTEGER NOT NULL DEFAULT 19,
  total_ttc_dzd REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_movements (
  id TEXT PRIMARY KEY,
  cashbox_id TEXT NOT NULL REFERENCES cashboxes(id),
  shift_id TEXT REFERENCES cashbox_shifts(id),
  direction TEXT NOT NULL,
  amount_dzd REAL NOT NULL,
  category TEXT NOT NULL,
  reference_type TEXT,
  reference_id TEXT,
  note TEXT DEFAULT '',
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  cashbox_id TEXT NOT NULL REFERENCES cashboxes(id),
  category TEXT NOT NULL,
  amount_dzd REAL NOT NULL,
  description TEXT NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS installment_plans (
  id TEXT PRIMARY KEY,
  sales_doc_id TEXT NOT NULL REFERENCES sales_documents(id),
  customer_id TEXT NOT NULL REFERENCES customers(id),
  total_amount_dzd REAL NOT NULL,
  down_payment_dzd REAL NOT NULL,
  financed_amount_dzd REAL NOT NULL,
  installment_count INTEGER NOT NULL,
  frequency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS installment_payments (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES installment_plans(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  due_date_iso TEXT NOT NULL,
  amount_dzd REAL NOT NULL,
  paid_dzd REAL NOT NULL DEFAULT 0,
  paid_at TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING'
);

CREATE TABLE IF NOT EXISTS dining_tables (
  id TEXT PRIMARY KEY,
  branch_id TEXT NOT NULL REFERENCES branches(id),
  zone_name TEXT NOT NULL DEFAULT 'Salle Principale',
  table_number TEXT NOT NULL,
  seats INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'FREE',
  active_cart_json TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS invoice_templates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  format TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'bilingual',
  elements_json TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS license_state (
  id TEXT PRIMARY KEY,
  edition TEXT NOT NULL DEFAULT 'PRO',
  license_key TEXT NOT NULL,
  activated_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_outbox (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  synced INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  synced_at TEXT
);

CREATE TABLE IF NOT EXISTS security_state (
  id TEXT PRIMARY KEY,
  hwid_hash TEXT NOT NULL,
  lease_envelope TEXT NOT NULL,
  last_monotonic_ts INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lan_config (
  id TEXT PRIMARY KEY,
  host_enabled INTEGER NOT NULL DEFAULT 0,
  host_port INTEGER NOT NULL DEFAULT 4321,
  pairing_code TEXT NOT NULL DEFAULT '',
  station_mode TEXT NOT NULL DEFAULT 'FULL',
  master_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
`;

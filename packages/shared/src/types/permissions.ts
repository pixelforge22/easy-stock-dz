import { UserRole } from './domain.js';

export const PERMISSION_KEYS = [
  'pos_sell_retail',
  'pos_sell_wholesale',
  'pos_apply_discount',
  'inventory_view',
  'inventory_manage',
  'inventory_audit',
  'purchases_manage',
  'finance_view_revenue',
  'finance_manage_expenses',
  'installments_manage',
  'customers_manage',
  'settings_manage',
  'users_manage',
  'lan_manage',
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export type UserPermissions = Record<PermissionKey, boolean>;

export type StationMode = 'FULL' | 'CASHIER_ONLY' | 'STOCK_ONLY';

export interface PermissionMeta {
  key: PermissionKey;
  group: 'POS' | 'INVENTORY' | 'FINANCE' | 'ADMIN';
  labelEn: string;
  labelFr: string;
  labelAr: string;
  descriptionAr: string;
}

export const PERMISSION_CATALOG: PermissionMeta[] = [
  {
    key: 'pos_sell_retail',
    group: 'POS',
    labelEn: 'POS Retail Sales & Calculator',
    labelFr: 'Vente Détail & Calculatrice',
    labelAr: 'البيع بالتجزئة والآلة الحاسبة',
    descriptionAr: 'السماح بمسح الباركود والبيع بسعر التجزئة وحساب الباقي',
  },
  {
    key: 'pos_sell_wholesale',
    group: 'POS',
    labelEn: 'Wholesale & Semi-Wholesale Pricing',
    labelFr: 'Vente Gros & Demi-Gros',
    labelAr: 'البيع بالجملة ونصف الجملة',
    descriptionAr: 'السماح بتغيير السعر إلى الجملة أو نصف الجملة في نقطة البيع',
  },
  {
    key: 'pos_apply_discount',
    group: 'POS',
    labelEn: 'Apply Discounts & Price Override',
    labelFr: 'Remises & Modification Prix',
    labelAr: 'منح تخفيضات أو تعديل السعر',
    descriptionAr: 'السماح بتطبيق نسبة تخفيض على المنتجات في السلة',
  },
  {
    key: 'inventory_view',
    group: 'INVENTORY',
    labelEn: 'View Stock & Prices',
    labelFr: 'Consulter Stock & Prix',
    labelAr: 'عرض المخزون والأسعار',
    descriptionAr: 'الاطلاع على قائمة المنتجات والكميات المتوفرة وأسعار البيع',
  },
  {
    key: 'inventory_manage',
    group: 'INVENTORY',
    labelEn: 'Add / Edit Products & Enter Stock',
    labelFr: 'Ajouter / Modifier Stock',
    labelAr: 'إدخال السلعة وتعديل المنتجات',
    descriptionAr: 'إضافة منتجات جديدة، تعديل الأسعار، استيراد إكسل وإدخال كميات جديدة',
  },
  {
    key: 'inventory_audit',
    group: 'INVENTORY',
    labelEn: 'Stocktaking & Stock Adjustments',
    labelFr: 'Inventaire & Ajustements',
    labelAr: 'الجرد وتعديل الكميات',
    descriptionAr: 'إجراء الجرد الفعلي وتعديل فروقات المخزون',
  },
  {
    key: 'purchases_manage',
    group: 'INVENTORY',
    labelEn: 'Supplier Purchases & Cost (WAC)',
    labelFr: 'Achats Fournisseurs & Coût',
    labelAr: 'مشتريات الموردين وسعر الشراء',
    descriptionAr: 'إدخال فواتير الشراء من الموردين والاطلاع على تكلفة الشراء',
  },
  {
    key: 'finance_view_revenue',
    group: 'FINANCE',
    labelEn: 'View Revenue, Profits & Dashboard',
    labelFr: 'Voir Revenus, Bénéfices & Stats',
    labelAr: 'رؤية المداخيل والأرباح ولوحة التحكم',
    descriptionAr: 'الاطلاع على رقم الأعمال، الأرباح الصافية، ورصيد الصندوق الكلي',
  },
  {
    key: 'finance_manage_expenses',
    group: 'FINANCE',
    labelEn: 'Record Expenses & Cashbox',
    labelFr: 'Dépenses & Caisse',
    labelAr: 'تسجيل المصاريف وحركة الصندوق',
    descriptionAr: 'إضافة مصاريف المحل وإدارة حركة الخزينة',
  },
  {
    key: 'installments_manage',
    group: 'FINANCE',
    labelEn: 'Customer Credit & Installments',
    labelFr: 'Crédit Client & Facilités',
    labelAr: 'البيع بالتقسيط وديون الزبائن',
    descriptionAr: 'إدارة ملفات التقسيط وتحصيل الدفعات الشهرية',
  },
  {
    key: 'customers_manage',
    group: 'POS',
    labelEn: 'Manage Customers & Suppliers',
    labelFr: 'Gérer Clients & Fournisseurs',
    labelAr: 'إدارة الزبائن والموردين',
    descriptionAr: 'إضافة وتعديل بيانات الزبائن والموردين',
  },
  {
    key: 'settings_manage',
    group: 'ADMIN',
    labelEn: 'Company Profile & Invoice Designer',
    labelFr: 'Paramètres & Modèles Facture',
    labelAr: 'إعدادات المحل ومصمم الفواتير',
    descriptionAr: 'تعديل المعلومات القانونية للمؤسسة وقوالب الطباعة',
  },
  {
    key: 'users_manage',
    group: 'ADMIN',
    labelEn: 'Manage Employees & Permissions',
    labelFr: 'Gérer Employés & Permissions',
    labelAr: 'إدارة العمال والصلاحيات',
    descriptionAr: 'إنشاء حسابات العمال وتحديد كلمات السر وصلاحيات كل عامل',
  },
  {
    key: 'lan_manage',
    group: 'ADMIN',
    labelEn: 'LAN Multi-PC Network Host',
    labelFr: 'Réseau Local Multi-PC (LAN)',
    labelAr: 'إدارة الشبكة المحلية والأجهزة المرتبطة',
    descriptionAr: 'تشغيل وضع المضيف لربط حواسيب أخرى (كاشير / مخزون) على نفس الشبكة',
  },
];

export function createEmptyPermissions(): UserPermissions {
  return {
    pos_sell_retail: false,
    pos_sell_wholesale: false,
    pos_apply_discount: false,
    inventory_view: false,
    inventory_manage: false,
    inventory_audit: false,
    purchases_manage: false,
    finance_view_revenue: false,
    finance_manage_expenses: false,
    installments_manage: false,
    customers_manage: false,
    settings_manage: false,
    users_manage: false,
    lan_manage: false,
  };
}

export function createAllPermissions(): UserPermissions {
  return {
    pos_sell_retail: true,
    pos_sell_wholesale: true,
    pos_apply_discount: true,
    inventory_view: true,
    inventory_manage: true,
    inventory_audit: true,
    purchases_manage: true,
    finance_view_revenue: true,
    finance_manage_expenses: true,
    installments_manage: true,
    customers_manage: true,
    settings_manage: true,
    users_manage: true,
    lan_manage: true,
  };
}

export type PermissionPresetName =
  | 'OWNER'
  | 'CASHIER'
  | 'CASHIER_WHOLESALE'
  | 'STOCK_MANAGER'
  | 'MANAGER';

export const PERMISSION_PRESETS: Record<PermissionPresetName, UserPermissions> = {
  OWNER: createAllPermissions(),
  CASHIER: {
    ...createEmptyPermissions(),
    pos_sell_retail: true,
    inventory_view: true,
  },
  CASHIER_WHOLESALE: {
    ...createEmptyPermissions(),
    pos_sell_retail: true,
    pos_sell_wholesale: true,
    inventory_view: true,
    customers_manage: true,
  },
  STOCK_MANAGER: {
    ...createEmptyPermissions(),
    inventory_view: true,
    inventory_manage: true,
    inventory_audit: true,
    purchases_manage: true,
    customers_manage: true,
  },
  MANAGER: {
    ...createAllPermissions(),
    users_manage: false,
    lan_manage: false,
    settings_manage: false,
  },
};

export function defaultPermissionsForRole(role: UserRole, isOwner = false): UserPermissions {
  if (isOwner || role === 'ADMIN') return createAllPermissions();
  switch (role) {
    case 'CASHIER':
      return { ...PERMISSION_PRESETS.CASHIER };
    case 'WAREHOUSE':
      return { ...PERMISSION_PRESETS.STOCK_MANAGER };
    case 'MANAGER':
      return { ...PERMISSION_PRESETS.MANAGER };
    case 'ACCOUNTANT':
      return {
        ...createEmptyPermissions(),
        inventory_view: true,
        finance_view_revenue: true,
        finance_manage_expenses: true,
        installments_manage: true,
      };
    default:
      return { ...PERMISSION_PRESETS.CASHIER };
  }
}

export function normalizePermissions(
  raw: unknown,
  fallbackRole: UserRole = 'CASHIER',
  isOwner = false,
): UserPermissions {
  if (isOwner) return createAllPermissions();
  const base = defaultPermissionsForRole(fallbackRole, false);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const out = createEmptyPermissions();
  let hasAnyExplicitKey = false;
  for (const key of PERMISSION_KEYS) {
    if (typeof obj[key] === 'boolean') {
      out[key] = obj[key] as boolean;
      hasAnyExplicitKey = true;
    } else {
      out[key] = base[key];
    }
  }
  return hasAnyExplicitKey ? out : base;
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isOwner: boolean;
  permissions: UserPermissions;
  branchId: string;
  active: boolean;
}

export function hasPermission(
  user: Pick<AuthenticatedUser, 'isOwner' | 'permissions'> | null | undefined,
  permission: PermissionKey,
  stationMode: StationMode = 'FULL',
): boolean {
  if (!user) return false;
  if (stationMode === 'CASHIER_ONLY') {
    const allowedInCashierStation: PermissionKey[] = [
      'pos_sell_retail',
      'pos_sell_wholesale',
      'pos_apply_discount',
      'inventory_view',
    ];
    if (!allowedInCashierStation.includes(permission)) return false;
  } else if (stationMode === 'STOCK_ONLY') {
    const allowedInStockStation: PermissionKey[] = [
      'inventory_view',
      'inventory_manage',
      'inventory_audit',
      'purchases_manage',
      'customers_manage',
    ];
    if (!allowedInStockStation.includes(permission)) return false;
  }
  if (user.isOwner) return true;
  return Boolean(user.permissions?.[permission]);
}

export function canViewCostAndProfit(
  user: Pick<AuthenticatedUser, 'isOwner' | 'permissions'> | null | undefined,
  stationMode: StationMode = 'FULL',
): boolean {
  if (stationMode === 'CASHIER_ONLY') return false;
  return (
    hasPermission(user, 'finance_view_revenue', stationMode) ||
    hasPermission(user, 'purchases_manage', stationMode)
  );
}

export function sanitizeProductForUser<T extends Record<string, unknown>>(
  product: T,
  user: Pick<AuthenticatedUser, 'isOwner' | 'permissions'> | null | undefined,
  stationMode: StationMode = 'FULL',
): T {
  if (canViewCostAndProfit(user, stationMode)) return product;
  const copy = { ...product };
  if ('wac_cost_dzd' in copy) {
    (copy as Record<string, unknown>).wac_cost_dzd = 0;
  }
  if ('wacCostDzd' in copy) {
    (copy as Record<string, unknown>).wacCostDzd = 0;
  }
  return copy;
}

export function sanitizeSaleForUser<T extends Record<string, unknown>>(
  sale: T,
  user: Pick<AuthenticatedUser, 'isOwner' | 'permissions'> | null | undefined,
  stationMode: StationMode = 'FULL',
): T {
  if (hasPermission(user, 'finance_view_revenue', stationMode)) return sale;
  const copy = { ...sale };
  if ('estimated_profit_dzd' in copy) {
    (copy as Record<string, unknown>).estimated_profit_dzd = 0;
  }
  if (Array.isArray(copy.lines)) {
    (copy as Record<string, unknown>).lines = copy.lines.map((line: Record<string, unknown>) => ({
      ...line,
      wac_cost_dzd: 0,
      estimated_profit_dzd: 0,
    }));
  }
  return copy;
}

import type { AppEdition, CompanyProfile, InvoiceTemplate, LicenseState } from '@sahl/shared';

export interface ElectronBridge {
  isDesktop: true;
  invoke<T = unknown>(channel: string, payload?: unknown): Promise<T>;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridge;
  }
}

export function isDesktopRuntime(): boolean {
  return Boolean(window.electronAPI?.isDesktop);
}

async function request<T>(
  ipcChannel: string,
  httpMethod: 'GET' | 'POST' | 'PUT' | 'PATCH',
  httpPath: string,
  body?: unknown,
): Promise<T> {
  if (window.electronAPI?.isDesktop) {
    return window.electronAPI.invoke<T>(ipcChannel, body);
  }

  const res = await fetch(httpPath, {
    method: httpMethod,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const sahlClient = {
  login: (body: { usernameOrPin: string; secret: string; mode?: 'PASSWORD' | 'PIN' }) =>
    request<{ user: { id: string; username: string; fullName: string; role: string; branchId: string } }>(
      'auth:login',
      'POST',
      '/api/auth/login',
      body,
    ),

  getCompany: () => request<CompanyProfile>('company:get', 'GET', '/api/company'),
  updateCompany: (patch: Partial<CompanyProfile>) =>
    request<CompanyProfile>('company:update', 'PUT', '/api/company', patch),

  getDashboard: () =>
    request<Record<string, number>>('dashboard:get', 'GET', '/api/dashboard'),

  listCategories: () =>
    request<Array<Record<string, unknown>>>('categories:list', 'GET', '/api/categories'),

  listProducts: (search = '') =>
    request<Array<Record<string, unknown>>>(
      'products:list',
      'GET',
      `/api/products?search=${encodeURIComponent(search)}`,
      { search },
    ),

  upsertProduct: (product: Record<string, unknown>) =>
    request<Record<string, unknown>>('products:upsert', 'POST', '/api/products', product),

  importProducts: (rows: Array<Record<string, unknown>>) =>
    request<{ imported: number }>('products:import', 'POST', '/api/products/import', { rows }),

  getStockAlerts: () =>
    request<{ lowStock: Array<Record<string, unknown>>; expiringSoon: Array<Record<string, unknown>> }>(
      'inventory:alerts',
      'GET',
      '/api/inventory/alerts',
    ),

  listSerials: (productId?: string) =>
    request<Array<Record<string, unknown>>>(
      'inventory:serials',
      'GET',
      productId ? `/api/inventory/serials?productId=${encodeURIComponent(productId)}` : '/api/inventory/serials',
      { productId },
    ),

  applyStockAudit: (items: Array<{ productId: string; countedQty: number; note?: string }>) =>
    request<{ adjustments: Array<{ productId: string; delta: number }> }>(
      'inventory:audit',
      'POST',
      '/api/inventory/audit',
      { items },
    ),

  listCustomers: () =>
    request<Array<Record<string, unknown>>>('customers:list', 'GET', '/api/customers'),

  upsertCustomer: (cust: Record<string, unknown>) =>
    request<Record<string, unknown>>('customers:upsert', 'POST', '/api/customers', cust),

  listSuppliers: () =>
    request<Array<Record<string, unknown>>>('suppliers:list', 'GET', '/api/suppliers'),

  upsertSupplier: (sup: Record<string, unknown>) =>
    request<Record<string, unknown>>('suppliers:upsert', 'POST', '/api/suppliers', sup),

  listSales: (limit = 50) =>
    request<Array<Record<string, unknown>>>('sales:list', 'GET', `/api/sales?limit=${limit}`, { limit }),

  getSaleById: (id: string) =>
    request<Record<string, unknown>>('sales:get', 'GET', `/api/sales/${id}`, { id }),

  createSale: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>('sales:create', 'POST', '/api/sales', payload),

  createPurchase: (payload: Record<string, unknown>) =>
    request<Record<string, unknown>>('purchases:create', 'POST', '/api/purchases', payload),

  listInstallments: () =>
    request<Array<Record<string, unknown>>>('installments:list', 'GET', '/api/installments'),

  payInstallment: (paymentId: string, amountDzd: number) =>
    request<Record<string, unknown>>(
      'installments:pay',
      'POST',
      `/api/installments/${paymentId}/pay`,
      { paymentId, amountDzd },
    ),

  getOpenShift: () => request<Record<string, unknown> | null>('shifts:openGet', 'GET', '/api/shifts/open'),
  openShift: (openingAmountDzd: number, userId?: string) =>
    request<Record<string, unknown>>('shifts:open', 'POST', '/api/shifts/open', {
      openingAmountDzd,
      userId,
    }),
  closeShift: (id: string, countedClosingDzd: number) =>
    request<Record<string, unknown>>('shifts:close', 'POST', `/api/shifts/${id}/close`, {
      id,
      countedClosingDzd,
    }),

  getFinance: () =>
    request<{
      expenses: Array<Record<string, unknown>>;
      movements: Array<Record<string, unknown>>;
      cashboxes: Array<Record<string, unknown>>;
    }>('finance:get', 'GET', '/api/finance'),

  recordExpense: (expense: { category: string; amountDzd: number; description: string }) =>
    request<Record<string, unknown>>('finance:expense', 'POST', '/api/finance/expenses', expense),

  listTables: () =>
    request<Array<Record<string, unknown>>>('restaurant:tables', 'GET', '/api/restaurant/tables'),

  updateTable: (id: string, status: 'FREE' | 'OCCUPIED' | 'RESERVED', activeCartJson?: string) =>
    request<Record<string, unknown>>(
      'restaurant:updateTable',
      'PATCH',
      `/api/restaurant/tables/${id}`,
      { id, status, activeCartJson },
    ),

  listTemplates: () => request<InvoiceTemplate[]>('templates:list', 'GET', '/api/templates'),
  saveTemplate: (tpl: InvoiceTemplate) =>
    request<InvoiceTemplate>('templates:save', 'POST', '/api/templates', tpl),

  listAuditLogs: () =>
    request<Array<Record<string, unknown>>>('audit:list', 'GET', '/api/audit-logs'),

  triggerDesktopSync: async () => {
    if (window.electronAPI?.isDesktop) {
      return window.electronAPI.invoke<{ synced: number }>('sync:run');
    }
    return { synced: 0 };
  },

  getDesktopDbInfo: async () => {
    if (!window.electronAPI?.isDesktop) return null;
    return window.electronAPI.invoke<{
      engine: string;
      dbPath: string;
      backupDir: string;
      sizeBytes: number;
      backupCount: number;
      lastBackupFile: string | null;
    }>('db:info');
  },

  backupDesktopDb: async () => {
    if (!window.electronAPI?.isDesktop) return null;
    return window.electronAPI.invoke<{
      backupFile: string;
      backupPath: string;
      sizeBytes: number;
    }>('db:backupNow');
  },

  openDesktopDbFolder: async () => {
    if (!window.electronAPI?.isDesktop) return;
    await window.electronAPI.invoke('db:openFolder');
  },

  getLicense: () => request<LicenseState>('license:get', 'GET', '/api/license'),
  activateLicense: (licenseKey: string) =>
    request<LicenseState>('license:activate', 'POST', '/api/license/activate', { licenseKey }),
  switchEdition: (edition: AppEdition) =>
    request<LicenseState>('license:edition', 'POST', '/api/license/edition', { edition }),
};

import {
  CreatePurchaseRequest,
  CreateSaleRequest,
  initializeAndSeedDatabase,
  openSqliteDatabase,
  SahlRepository,
} from '@sahl/db';
import { AppEdition, CompanyProfile, InvoiceTemplate } from '@sahl/shared';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow: BrowserWindow | null = null;
let repo: SahlRepository;
let closeDb: (() => void) | null = null;
let activeDataDir = '';
let activeDbPath = '';
let activeBackupDir = '';

function registerIpcHandlers(syncUrl: string) {
  ipcMain.handle('auth:login', (_e, body: { usernameOrPin: string; secret: string; mode?: 'PASSWORD' | 'PIN' }) => {
    const user = repo.authenticateUser(body.usernameOrPin, body.secret, body.mode ?? 'PASSWORD');
    if (!user) throw new Error('Invalid credentials or PIN');
    return { user };
  });

  ipcMain.handle('company:get', () => repo.getCompanyProfile());
  ipcMain.handle('company:update', (_e, patch: Partial<CompanyProfile>) => repo.updateCompanyProfile(patch));
  ipcMain.handle('dashboard:get', () => repo.getDashboardSummary());
  ipcMain.handle('categories:list', () => repo.listCategories());

  ipcMain.handle('products:list', (_e, body?: { search?: string }) => repo.listProducts(body?.search));
  ipcMain.handle('products:upsert', (_e, product: Parameters<SahlRepository['upsertProduct']>[0]) =>
    repo.upsertProduct(product),
  );
  ipcMain.handle(
    'products:import',
    (_e, body: { rows: Parameters<SahlRepository['bulkImportProducts']>[0] }) =>
      repo.bulkImportProducts(body.rows),
  );

  ipcMain.handle('inventory:alerts', () => repo.listStockAlerts());
  ipcMain.handle('inventory:serials', (_e, body?: { productId?: string }) =>
    repo.listSerials(body?.productId),
  );
  ipcMain.handle(
    'inventory:audit',
    (_e, body: { items: Array<{ productId: string; countedQty: number; note?: string }> }) =>
      repo.applyStockAudit(body.items),
  );

  ipcMain.handle('customers:list', () => repo.listCustomers());
  ipcMain.handle('customers:upsert', (_e, cust: Parameters<SahlRepository['upsertCustomer']>[0]) =>
    repo.upsertCustomer(cust),
  );
  ipcMain.handle('suppliers:list', () => repo.listSuppliers());
  ipcMain.handle('suppliers:upsert', (_e, sup: Parameters<SahlRepository['upsertSupplier']>[0]) =>
    repo.upsertSupplier(sup),
  );

  ipcMain.handle('sales:list', (_e, body?: { limit?: number }) => repo.listSalesDocuments(body?.limit));
  ipcMain.handle('sales:get', (_e, body: { id: string }) => repo.getSalesDocumentById(body.id));
  ipcMain.handle('sales:create', (_e, body: CreateSaleRequest) => repo.createSalesDocument(body));
  ipcMain.handle('purchases:create', (_e, body: CreatePurchaseRequest) =>
    repo.createPurchaseDocument(body),
  );

  ipcMain.handle('installments:list', () => repo.listInstallmentPlans());
  ipcMain.handle('installments:pay', (_e, body: { paymentId: string; amountDzd: number }) =>
    repo.payInstallment(body.paymentId, body.amountDzd),
  );

  ipcMain.handle('shifts:openGet', () => repo.getOpenShift());
  ipcMain.handle('shifts:open', (_e, body: { openingAmountDzd?: number; userId?: string }) =>
    repo.openShift('cash-main', body.userId, body.openingAmountDzd),
  );
  ipcMain.handle('shifts:close', (_e, body: { id: string; countedClosingDzd: number }) =>
    repo.closeShift(body.id, body.countedClosingDzd),
  );

  ipcMain.handle('finance:get', () => repo.listExpensesAndCashMovements());
  ipcMain.handle(
    'finance:expense',
    (_e, body: { category: string; amountDzd: number; description: string }) =>
      repo.recordExpense(body),
  );

  ipcMain.handle('restaurant:tables', () => repo.listDiningTables());
  ipcMain.handle(
    'restaurant:updateTable',
    (_e, body: { id: string; status: 'FREE' | 'OCCUPIED' | 'RESERVED'; activeCartJson?: string }) =>
      repo.updateDiningTable(body.id, body.status, body.activeCartJson),
  );

  ipcMain.handle('templates:list', () => repo.listTemplates());
  ipcMain.handle('templates:save', (_e, tpl: InvoiceTemplate) => repo.saveTemplate(tpl));
  ipcMain.handle('audit:list', () => repo.listAuditLogs());

  ipcMain.handle('license:get', () => repo.getLicenseState());
  ipcMain.handle('license:activate', (_e, body: { licenseKey: string }) =>
    repo.activateLicense(body.licenseKey),
  );
  ipcMain.handle('license:edition', (_e, body: { edition: AppEdition }) => {
    const next = repo.switchEdition(body.edition);
    mainWindow?.setTitle(`${next.definition.nameEn} — Smart Stock & Business Suite`);
    return next;
  });

  ipcMain.handle('db:info', () => {
    const sizeBytes = existsSync(activeDbPath) ? statSync(activeDbPath).size : 0;
    const backups = existsSync(activeBackupDir) ? readdirSync(activeBackupDir).sort() : [];
    return {
      engine: 'Built-in SQLite (node:sqlite WAL)',
      dbPath: activeDbPath,
      backupDir: activeBackupDir,
      sizeBytes,
      backupCount: backups.length,
      lastBackupFile: backups.length > 0 ? backups[backups.length - 1] : null,
    };
  });

  ipcMain.handle('db:backupNow', () => {
    mkdirSync(activeBackupDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = `easy-dz-manual-${stamp}.db`;
    const backupPath = path.join(activeBackupDir, backupFile);
    copyFileSync(activeDbPath, backupPath);
    return {
      backupFile,
      backupPath,
      sizeBytes: statSync(backupPath).size,
    };
  });

  ipcMain.handle('db:openFolder', async () => {
    await shell.openPath(activeDataDir);
    return { opened: true };
  });

  ipcMain.handle('sync:run', async () => {
    const pending = repo.getPendingSyncOutbox(50) as Array<{
      id: string;
      entity_type: string;
      entity_id: string;
      payload_json: string;
    }>;
    if (pending.length === 0) return { synced: 0 };

    const res = await fetch(`${syncUrl}/api/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: pending.map((p) => ({
          id: p.id,
          entityType: p.entity_type,
          entityId: p.entity_id,
          payload: JSON.parse(p.payload_json),
        })),
      }),
    });
    if (!res.ok) {
      throw new Error(`Sync failed: HTTP ${res.status}`);
    }
    const data = (await res.json()) as { acceptedIds: string[] };
    repo.markOutboxSynced(data.acceptedIds);
    return { synced: data.acceptedIds.length };
  });
}

function createWindow() {
  const preloadPath = path.resolve(__dirname, '../src/preload.cjs');
  const license = repo.getLicenseState();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    title: `${license.definition.nameEn} — Smart Stock & Business Suite`,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const devUrl = process.env.SAHL_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    const editionWebDist = path.resolve(__dirname, '../web-dist/index.html');
    const workspaceWebDist = path.resolve(__dirname, '../../web/dist/index.html');
    mainWindow.loadFile(existsSync(editionWebDist) ? editionWebDist : workspaceWebDist);
  }
}

function resolveRequestedEdition(): AppEdition | undefined {
  const envEd = process.env.SAHL_EDITION?.toUpperCase();
  if (envEd === 'STARTER' || envEd === 'PRO' || envEd === 'ENTERPRISE') return envEd;
  const editionFile = path.resolve(__dirname, '../edition.json');
  if (existsSync(editionFile)) {
    const parsed = JSON.parse(readFileSync(editionFile, 'utf-8')) as { edition?: string };
    const fEd = parsed.edition?.toUpperCase();
    if (fEd === 'STARTER' || fEd === 'PRO' || fEd === 'ENTERPRISE') return fEd;
  }
  return undefined;
}

app.whenReady().then(() => {
  const requestedEdition = resolveRequestedEdition();
  if (requestedEdition) {
    process.env.SAHL_EDITION = requestedEdition;
  }
  activeDataDir = path.join(app.getPath('userData'), 'data');
  activeBackupDir = path.join(activeDataDir, 'backups');
  mkdirSync(activeDataDir, { recursive: true });
  mkdirSync(activeBackupDir, { recursive: true });
  const dbFilename = requestedEdition
    ? `easy-dz-${requestedEdition.toLowerCase()}.db`
    : 'sahl-dz-local.db';
  activeDbPath = path.join(activeDataDir, dbFilename);

  // Auto daily backup copy on startup if database exists
  if (existsSync(activeDbPath)) {
    const today = new Date().toISOString().slice(0, 10);
    const backupFile = path.join(activeBackupDir, `easy-dz-${today}.db`);
    if (!existsSync(backupFile)) {
      copyFileSync(activeDbPath, backupFile);
    }
  }

  const db = openSqliteDatabase(activeDbPath);
  initializeAndSeedDatabase(db);
  repo = new SahlRepository(db);
  if (requestedEdition && repo.getLicenseState().edition !== requestedEdition) {
    repo.switchEdition(requestedEdition);
  }
  closeDb = () => db.close();

  registerIpcHandlers(process.env.SAHL_SYNC_URL ?? 'http://localhost:4310');
  createWindow();
});

app.on('window-all-closed', () => {
  closeDb?.();
  if (process.platform !== 'darwin') app.quit();
});

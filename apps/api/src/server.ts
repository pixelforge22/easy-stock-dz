import cors from '@fastify/cors';
import {
  CreatePurchaseRequest,
  CreateSaleRequest,
  initializeAndSeedDatabase,
  openSqliteDatabase,
  SahlRepository,
} from '@sahl/db';
import { AppEdition, CompanyProfile, InvoiceTemplate } from '@sahl/shared';
import Fastify from 'fastify';
import path from 'node:path';

export function buildApiServer(dbPath = process.env.SAHL_DB_PATH ?? path.resolve('sahl-web.db')) {
  const db = openSqliteDatabase(dbPath);
  initializeAndSeedDatabase(db);
  const repo = new SahlRepository(db);

  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.get('/api/health', async () => ({ status: 'ok', engine: 'node:sqlite' }));

  app.get('/api/license', async () => repo.getLicenseState());
  app.post<{ Body: { licenseKey: string } }>('/api/license/activate', async (req, reply) => {
    try {
      return repo.activateLicense(req.body.licenseKey);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Invalid key' });
    }
  });
  app.post<{ Body: { edition: AppEdition } }>('/api/license/edition', async (req) =>
    repo.switchEdition(req.body.edition),
  );

  app.post<{
    Body: { usernameOrPin: string; secret: string; mode?: 'PASSWORD' | 'PIN' };
  }>('/api/auth/login', async (req, reply) => {
    const user = repo.authenticateUser(
      req.body.usernameOrPin,
      req.body.secret,
      req.body.mode ?? 'PASSWORD',
    );
    if (!user) {
      return reply.code(401).send({ error: 'Invalid credentials or PIN' });
    }
    return { user };
  });

  app.get('/api/users', async () => repo.listUsers());
  app.get('/api/branches', async () => repo.listBranchesAndWarehouses());
  app.get('/api/company', async () => repo.getCompanyProfile());
  app.put<{ Body: Partial<CompanyProfile> }>('/api/company', async (req) =>
    repo.updateCompanyProfile(req.body),
  );

  app.get('/api/categories', async () => repo.listCategories());
  app.get<{ Querystring: { search?: string; warehouseId?: string } }>(
    '/api/products',
    async (req) => repo.listProducts(req.query.search, req.query.warehouseId),
  );
  app.post<{ Body: Parameters<SahlRepository['upsertProduct']>[0] }>(
    '/api/products',
    async (req) => repo.upsertProduct(req.body),
  );
  app.post<{ Body: { rows: Parameters<SahlRepository['bulkImportProducts']>[0] } }>(
    '/api/products/import',
    async (req) => repo.bulkImportProducts(req.body.rows),
  );

  app.get<{ Querystring: { warehouseId?: string } }>('/api/inventory/alerts', async (req) =>
    repo.listStockAlerts(req.query.warehouseId),
  );
  app.get<{ Querystring: { productId?: string } }>('/api/inventory/serials', async (req) =>
    repo.listSerials(req.query.productId),
  );
  app.post<{
    Body: {
      items: Array<{ productId: string; countedQty: number; note?: string }>;
      warehouseId?: string;
    };
  }>('/api/inventory/audit', async (req) =>
    repo.applyStockAudit(req.body.items, req.body.warehouseId),
  );

  app.get('/api/customers', async () => repo.listCustomers());
  app.post<{ Body: Parameters<SahlRepository['upsertCustomer']>[0] }>(
    '/api/customers',
    async (req) => repo.upsertCustomer(req.body),
  );
  app.get('/api/suppliers', async () => repo.listSuppliers());
  app.post<{ Body: Parameters<SahlRepository['upsertSupplier']>[0] }>(
    '/api/suppliers',
    async (req) => repo.upsertSupplier(req.body),
  );

  app.get<{ Querystring: { limit?: string } }>('/api/sales', async (req) =>
    repo.listSalesDocuments(req.query.limit ? Number(req.query.limit) : 50),
  );
  app.get<{ Params: { id: string } }>('/api/sales/:id', async (req, reply) => {
    const doc = repo.getSalesDocumentById(req.params.id);
    if (!doc) return reply.code(404).send({ error: 'Document not found' });
    return doc;
  });
  app.post<{ Body: CreateSaleRequest }>('/api/sales', async (req) =>
    repo.createSalesDocument(req.body),
  );

  app.post<{ Body: CreatePurchaseRequest }>('/api/purchases', async (req) =>
    repo.createPurchaseDocument(req.body),
  );

  app.get('/api/installments', async () => repo.listInstallmentPlans());
  app.post<{ Params: { paymentId: string }; Body: { amountDzd: number; cashboxId?: string } }>(
    '/api/installments/:paymentId/pay',
    async (req) =>
      repo.payInstallment(req.params.paymentId, req.body.amountDzd, req.body.cashboxId),
  );

  app.get<{ Querystring: { cashboxId?: string } }>('/api/shifts/open', async (req) =>
    repo.getOpenShift(req.query.cashboxId),
  );
  app.post<{ Body: { cashboxId?: string; userId?: string; openingAmountDzd?: number } }>(
    '/api/shifts/open',
    async (req) =>
      repo.openShift(req.body.cashboxId, req.body.userId, req.body.openingAmountDzd),
  );
  app.post<{ Params: { id: string }; Body: { countedClosingDzd: number } }>(
    '/api/shifts/:id/close',
    async (req) => repo.closeShift(req.params.id, req.body.countedClosingDzd),
  );

  app.get('/api/finance', async () => repo.listExpensesAndCashMovements());
  app.post<{
    Body: { branchId?: string; cashboxId?: string; category: string; amountDzd: number; description: string };
  }>('/api/finance/expenses', async (req) => repo.recordExpense(req.body));

  app.get('/api/restaurant/tables', async () => repo.listDiningTables());
  app.patch<{
    Params: { id: string };
    Body: { status: 'FREE' | 'OCCUPIED' | 'RESERVED'; activeCartJson?: string };
  }>('/api/restaurant/tables/:id', async (req) =>
    repo.updateDiningTable(req.params.id, req.body.status, req.body.activeCartJson),
  );

  app.get('/api/templates', async () => repo.listTemplates());
  app.post<{ Body: InvoiceTemplate }>('/api/templates', async (req) =>
    repo.saveTemplate(req.body),
  );

  app.get('/api/dashboard', async () => repo.getDashboardSummary());
  app.get('/api/audit-logs', async () => repo.listAuditLogs());

  app.post<{ Body: { events: Array<{ id: string; entityType: string; entityId: string; payload: unknown }> } }>(
    '/api/sync/push',
    async (req) => {
      // Acknowledge idempotent sync events from offline desktop branches
      return { acceptedIds: req.body.events.map((e) => e.id), serverTime: new Date().toISOString() };
    },
  );

  app.addHook('onClose', async () => {
    db.close();
  });

  return app;
}

const isMain = process.argv[1]?.endsWith('server.ts') || process.argv[1]?.endsWith('server.js');
if (isMain) {
  const port = Number(process.env.PORT ?? 4310);
  const app = buildApiServer();
  app.listen({ port, host: '0.0.0.0' }).catch((err) => {
    app.log.error(err);
    process.exit(1);
  });
}

import cors from '@fastify/cors';
import {
  CreatePurchaseRequest,
  CreateSaleRequest,
  initializeAndSeedDatabase,
  openSqliteDatabase,
  SahlRepository,
} from '@sahl/db';
import {
  AppEdition,
  CompanyProfile,
  InvoiceTemplate,
  LicenseApp,
  LicenseFeatures,
  verifyLicenseKey,
} from '@sahl/shared';
import Fastify from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { loadApiEnv } from './env.js';
import {
  listLicenseActivationsFromNeon,
  OnlineLicenseRegistry,
  redeemLicenseInNeon,
} from './licenseStore.js';
import {
  FEEDBACK_CATEGORIES,
  FeedbackCategory,
  FeedbackInput,
  FeedbackStore,
  FeedbackTable,
  validateAndSanitizeFeedback,
} from './feedbackStore.js';

if (!process.env.VITEST) {
  loadApiEnv();
}

export function buildApiServer(dbPath = process.env.SAHL_DB_PATH ?? path.resolve('sahl-web.db')) {
  const db = openSqliteDatabase(dbPath);
  initializeAndSeedDatabase(db);
  const repo = new SahlRepository(db);

  const app = Fastify({ logger: true });
  const feedbackStore = new FeedbackStore(db, process.env.DATABASE_URL, app.log);
  const licenseRegistry = new OnlineLicenseRegistry(db);

  const verifyAdminToken = (headerVal: string | string[] | undefined): boolean => {
    const expected = (process.env.LICENSE_ADMIN_TOKEN ?? 'PF-ADMIN-DEV-2026').trim();
    const provided = Array.isArray(headerVal) ? headerVal[0] : (headerVal ?? '');
    if (!expected || !provided) return false;
    const a = Buffer.from(provided.trim(), 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  };

  app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: '@sahl/api',
    engine: 'node:sqlite',
    feedbackStorage: feedbackStore.hasNeonConfigured() ? 'neon' : 'sqlite-fallback',
  }));

  app.get('/api/health', async () => ({
    status: 'ok',
    engine: 'node:sqlite',
    feedbackStorage: feedbackStore.hasNeonConfigured() ? 'neon' : 'sqlite-fallback',
  }));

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
  app.post<{ Body: { licenseKey: string; expectedApp?: LicenseApp; machineId?: string } }>(
    '/api/license/verify',
    async (req) =>
      verifyLicenseKey(req.body.licenseKey, {
        expectedApp: req.body.expectedApp,
        machineId: req.body.machineId,
      }),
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
  app.post<{ Body: Parameters<SahlRepository['createUser']>[0] }>('/api/users', async (req, reply) => {
    try {
      return reply.code(201).send(repo.createUser(req.body));
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Invalid user' });
    }
  });
  app.patch<{ Params: { id: string }; Body: Parameters<SahlRepository['updateUser']>[1] }>(
    '/api/users/:id',
    async (req, reply) => {
      try {
        return repo.updateUser(req.params.id, req.body);
      } catch (err) {
        return reply.code(400).send({ error: err instanceof Error ? err.message : 'Update failed' });
      }
    },
  );
  app.delete<{ Params: { id: string } }>('/api/users/:id', async (req, reply) => {
    try {
      return repo.deleteUser(req.params.id);
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'Delete failed' });
    }
  });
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

  function registerFeedbackRoutes(basePath: string, table: FeedbackTable) {
    app.post<{ Body: FeedbackInput }>(basePath, async (req, reply) => {
      const headerUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      const validated = validateAndSanitizeFeedback(req.body, headerUa);
      if (!validated.ok) {
        return reply.code(400).send({ ok: false, error: validated.error });
      }
      const result = await feedbackStore.createFeedback(validated.data, table);
      return reply.code(201).send({
        ok: true,
        storage: result.storage,
        feedback: result.feedback,
      });
    });

    app.get<{ Querystring: { limit?: string; category?: string } }>(
      basePath,
      async (req, reply) => {
        const limit = req.query.limit ? Number(req.query.limit) : 20;
        if (req.query.limit !== undefined && (!Number.isFinite(limit) || limit < 1)) {
          return reply.code(400).send({ ok: false, error: 'Invalid limit parameter.' });
        }

        let category: FeedbackCategory | undefined;
        if (req.query.category) {
          const matched = FEEDBACK_CATEGORIES.find(
            (c) => c.toLowerCase() === req.query.category!.trim().toLowerCase(),
          );
          if (!matched) {
            return reply.code(400).send({
              ok: false,
              error: `Invalid category. Expected one of: ${FEEDBACK_CATEGORIES.join(', ')}.`,
            });
          }
          category = matched;
        }

        const data = await feedbackStore.listFeedback({ limit, category, table });
        return { ok: true, ...data };
      },
    );
  }

  registerFeedbackRoutes('/api/feedback', 'preview_feedback');
  registerFeedbackRoutes('/api/quick/feedback', 'quick_feedback');

  app.post('/api/licenses/redeem', async (request, reply) => {
    const body = (request.body ?? {}) as {
      licenseKey?: string;
      machineCode?: string;
      macAddress?: string;
      edition?: string;
      tenantSeed?: string;
    };
    if (!body.licenseKey || !body.machineCode) {
      return reply.code(400).send({ ok: false, error: 'licenseKey and machineCode are required' });
    }
    const result = await redeemLicenseInNeon({
      licenseKey: body.licenseKey,
      machineCode: body.machineCode,
      macAddress: body.macAddress,
      edition: body.edition,
      tenantSeed: body.tenantSeed,
    });
    if (!result.ok) {
      return reply.code(409).send(result);
    }
    return reply.code(result.status === 'activated' ? 201 : 200).send(result);
  });

  app.get('/api/licenses/activations', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized: valid x-admin-token required' });
    }
    const query = (request.query ?? {}) as { limit?: string };
    const limit = Number(query.limit ?? 50);
    const items = await listLicenseActivationsFromNeon(Number.isFinite(limit) ? limit : 50);
    return { ok: true, totalCount: items.length, items };
  });

  // -------------------------------------------------------------------------
  // Online License v3 Protocol (Ed25519 Signed Leases + Multi-Device Registry)
  // -------------------------------------------------------------------------
  app.post('/api/v2/licenses/activate', async (request, reply) => {
    const body = (request.body ?? {}) as {
      licenseKey?: string;
      hwid?: string;
      machineName?: string;
      macAddress?: string | null;
      app?: LicenseApp;
    };
    if (!body.licenseKey || !body.hwid) {
      return reply.code(400).send({
        ok: false,
        code: 'LICENSE_INVALID_FORMAT',
        error: 'licenseKey and hwid are required',
        terminate: true,
      });
    }
    const result = await licenseRegistry.activateLicense({
      licenseKey: body.licenseKey,
      hwid: body.hwid,
      machineName: body.machineName,
      macAddress: body.macAddress,
      app: body.app ?? 'EASY_STOCK',
      ipAddress: request.ip,
    });
    return reply.code(result.ok ? 200 : 403).send(result);
  });

  app.post('/api/v2/licenses/heartbeat', async (request, reply) => {
    const body = (request.body ?? {}) as {
      keyHash?: string;
      hwid?: string;
      app?: LicenseApp;
      machineName?: string;
    };
    if (!body.keyHash || !body.hwid) {
      return reply.code(400).send({
        ok: false,
        code: 'LICENSE_TAMPER_DETECTED',
        error: 'keyHash and hwid are required',
        terminate: true,
      });
    }
    const result = await licenseRegistry.heartbeat({
      keyHash: body.keyHash,
      hwid: body.hwid,
      app: body.app ?? 'EASY_STOCK',
      machineName: body.machineName,
      ipAddress: request.ip,
    });
    return reply.code(result.ok ? 200 : 403).send(result);
  });

  app.post('/api/v2/admin/licenses/generate', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized: valid x-admin-token required' });
    }
    const body = (request.body ?? {}) as {
      app?: LicenseApp;
      edition?: AppEdition;
      tenantName?: string;
      maxDevices?: number;
      expiresAt?: string | null;
      notes?: string;
      count?: number;
      features?: Partial<LicenseFeatures>;
    };
    const count = Math.min(Math.max(Number(body.count ?? 1), 1), 100);
    const edition: AppEdition =
      body.edition === 'STARTER' || body.edition === 'PRO' || body.edition === 'ENTERPRISE'
        ? body.edition
        : 'PRO';
    const generated = [];
    for (let i = 0; i < count; i++) {
      const tenantName =
        count > 1 ? `${body.tenantName || 'Client'} #${i + 1}` : (body.tenantName || 'Client');
      generated.push(
        await licenseRegistry.issueLicense({
          app: body.app ?? 'EASY_STOCK',
          edition,
          tenantName,
          maxDevices: body.maxDevices ?? 1,
          expiresAt: body.expiresAt ?? null,
          notes: body.notes ?? '',
          features: body.features,
        }),
      );
    }
    return reply.code(201).send({
      ok: true,
      count: generated.length,
      licenses: generated,
    });
  });

  app.get('/api/v2/admin/licenses', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    const query = (request.query ?? {}) as { limit?: string };
    const items = await licenseRegistry.listIssuedLicenses(Number(query.limit ?? 100));
    return { ok: true, totalCount: items.length, items };
  });

  app.get<{ Params: { keyHash: string } }>('/api/v2/admin/licenses/:keyHash/devices', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    const devices = await licenseRegistry.getLicenseDevices(request.params.keyHash);
    return { ok: true, devices };
  });

  app.post<{ Params: { keyHash: string } }>('/api/v2/admin/licenses/:keyHash/revoke', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    return licenseRegistry.setLicenseStatus(request.params.keyHash, 'REVOKED');
  });

  app.post<{ Params: { keyHash: string } }>('/api/v2/admin/licenses/:keyHash/reactivate', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    return licenseRegistry.setLicenseStatus(request.params.keyHash, 'ACTIVE');
  });

  app.post<{ Params: { keyHash: string } }>('/api/v2/admin/licenses/:keyHash/reset-devices', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    return licenseRegistry.resetDevices(request.params.keyHash);
  });

  app.get('/api/v2/admin/licenses/audit', async (request, reply) => {
    if (!verifyAdminToken(request.headers['x-admin-token'])) {
      return reply.code(401).send({ ok: false, error: 'Unauthorized' });
    }
    const query = (request.query ?? {}) as { limit?: string };
    const logs = await licenseRegistry.listAuditLogs(Number(query.limit ?? 100));
    return { ok: true, logs };
  });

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

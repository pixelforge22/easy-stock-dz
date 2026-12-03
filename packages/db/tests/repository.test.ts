import { describe, expect, it } from 'vitest';
import { initializeAndSeedDatabase, openSqliteDatabase, SahlRepository } from '../src/index.js';

function setupRepo() {
  const db = openSqliteDatabase(':memory:');
  initializeAndSeedDatabase(db);
  return { db, repo: new SahlRepository(db) };
}

describe('SahlRepository SQLite Integration', () => {
  it('seeds Algerian company profile, products, serials, and tables', () => {
    const { db, repo } = setupRepo();
    const company = repo.getCompanyProfile();
    expect(company.defaultCurrency).toBe('DZD');
    expect(company.taxRegime).toBe('REEL');
    expect(company.nif).toBeTruthy();

    const products = repo.listProducts();
    expect(products.length).toBeGreaterThanOrEqual(4);
    db.close();
  });

  it('performs atomic sale checkout with stock, serial, cashbox, and outbox updates', () => {
    const { db, repo } = setupRepo();
    const beforeCash = repo.getDashboardSummary().cashboxBalanceDzd;

    const sale = repo.createSalesDocument({
      docType: 'FACTURE',
      customerId: 'cust-b2b-1',
      paymentMethod: 'CASH',
      userId: 'user-admin',
      userName: 'admin',
      lines: [
        {
          productId: 'prod-1',
          productName: 'Samsung Galaxy A55 5G',
          unitName: 'pcs',
          quantity: 1,
          unitPriceHtDzd: 63500,
          tvaRate: 19,
          wacCostDzd: 54000,
          serialNumbers: ['35987610000001'],
        },
      ],
    }) as Record<string, unknown>;

    expect(String(sale.doc_number)).toMatch(/^FAC-/);
    expect(Number(sale.timbre_fiscal_dzd)).toBeGreaterThan(0);

    const serials = repo.listSerials('prod-1') as Array<{ serial_number: string; status: string }>;
    const soldSerial = serials.find((s) => s.serial_number === '35987610000001');
    expect(soldSerial?.status).toBe('SOLD');

    const afterCash = repo.getDashboardSummary().cashboxBalanceDzd;
    expect(afterCash).toBeGreaterThan(beforeCash);
    expect(repo.getPendingSyncOutbox().length).toBeGreaterThan(0);
    db.close();
  });

  it('recalculates WAC on purchase intake and creates/pays installment plans', () => {
    const { db, repo } = setupRepo();

    repo.createPurchaseDocument({
      supplierId: 'sup-1',
      paymentMethod: 'BANK_TRANSFER',
      lines: [
        {
          productId: 'prod-2',
          quantity: 8,
          unitCostHtDzd: 1950,
          tvaRate: 19,
        },
      ],
    });

    const prods = repo.listProducts('ACC-CHG-25') as Array<Record<string, unknown>>;
    // Previous: 42 * 1450 = 60900; New: 8 * 1950 = 15600; Total = 76500 / 50 = 1530
    expect(Number(prods[0].wac_cost_dzd)).toBe(1530);

    repo.createSalesDocument({
      docType: 'FACTURE',
      customerId: 'cust-b2b-1',
      paymentMethod: 'INSTALLMENT',
      lines: [
        {
          productId: 'prod-2',
          productName: 'Chargeur 25W',
          unitName: 'pcs',
          quantity: 10,
          unitPriceHtDzd: 2400,
          tvaRate: 19,
          wacCostDzd: 1530,
        },
      ],
      installmentConfig: {
        downPaymentDzd: 8560,
        installmentCount: 2,
        frequency: 'MONTHLY',
        startDateIso: '2026-05-01',
      },
    });

    const plans = repo.listInstallmentPlans();
    expect(plans).toHaveLength(1);
    expect(plans[0].payments).toHaveLength(2);

    const firstPaymentId = String((plans[0].payments[0] as Record<string, unknown>).id);
    const firstAmount = Number((plans[0].payments[0] as Record<string, unknown>).amount_dzd);
    const updated = repo.payInstallment(firstPaymentId, firstAmount) as Record<string, unknown>;
    expect(updated.status).toBe('PAID');
    db.close();
  });

  it('enforces edition gating for STARTER vs PRO vs ENTERPRISE', () => {
    const { db, repo } = setupRepo();
    const starterState = repo.switchEdition('STARTER');
    expect(starterState.edition).toBe('STARTER');

    expect(() =>
      repo.createSalesDocument({
        docType: 'FACTURE',
        customerId: 'cust-b2b-1',
        paymentMethod: 'INSTALLMENT',
        lines: [
          {
            productId: 'prod-2',
            productName: 'Chargeur 25W',
            unitName: 'pcs',
            quantity: 1,
            unitPriceHtDzd: 2400,
            tvaRate: 19,
            wacCostDzd: 1450,
          },
        ],
        installmentConfig: {
          downPaymentDzd: 500,
          installmentCount: 2,
          frequency: 'MONTHLY',
          startDateIso: '2026-06-01',
        },
      }),
    ).toThrow(/Easy Pro/i);

    const proState = repo.switchEdition('PRO');
    expect(proState.edition).toBe('PRO');
    db.close();
  });
});

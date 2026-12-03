import { describe, expect, it } from 'vitest';
import { calculateInvoiceTotals, calculateTimbreFiscal } from '../src/fiscal/algerianTax.js';

describe('Algerian Tax & Timbre Fiscal Engine', () => {
  it('computes TVA 19% and 9% breakdown plus cash Timbre Fiscal in REEL regime', () => {
    const result = calculateInvoiceTotals({
      taxRegime: 'REEL',
      paymentMethod: 'CASH',
      documentType: 'FACTURE',
      lines: [
        {
          productId: 'p1',
          productName: 'Smartphone',
          unitName: 'pcs',
          quantity: 1,
          unitPriceHtDzd: 10000,
          tvaRate: 19,
          wacCostDzd: 8000,
        },
        {
          productId: 'p2',
          productName: 'Cable',
          unitName: 'pcs',
          quantity: 2,
          unitPriceHtDzd: 1000,
          tvaRate: 9,
          wacCostDzd: 600,
        },
      ],
    });

    expect(result.totalHtDzd).toBe(12000);
    expect(result.totalTvaDzd).toBe(2080); // 1900 + 180
    expect(result.subtotalTtcDzd).toBe(14080);
    // 1% of 14080 = 140.8 -> ceil = 141 DA
    expect(result.timbreFiscalDzd).toBe(141);
    expect(result.netPayableDzd).toBe(14221);
    expect(result.estimatedProfitDzd).toBe(2800); // 12000 - (8000 + 1200)
  });

  it('enforces zero TVA in IFU regime even if products carry TVA rates', () => {
    const result = calculateInvoiceTotals({
      taxRegime: 'IFU',
      paymentMethod: 'BANK_TRANSFER',
      documentType: 'FACTURE',
      lines: [
        {
          productId: 'p1',
          productName: 'Router',
          unitName: 'pcs',
          quantity: 2,
          unitPriceHtDzd: 5000,
          tvaRate: 19,
          wacCostDzd: 3500,
        },
      ],
    });

    expect(result.totalTvaDzd).toBe(0);
    expect(result.tvaBreakdown).toEqual([]);
    expect(result.timbreFiscalDzd).toBe(0); // Bank transfer has 0 timbre
    expect(result.netPayableDzd).toBe(10000);
  });

  it('never applies Timbre Fiscal to CIB/Edahabia, Check, or Devis', () => {
    expect(calculateTimbreFiscal(50000, 'CIB_EDAHABIA', 'FACTURE')).toBe(0);
    expect(calculateTimbreFiscal(50000, 'CHECK', 'FACTURE')).toBe(0);
    expect(calculateTimbreFiscal(50000, 'CASH', 'DEVIS')).toBe(0);
    expect(calculateTimbreFiscal(50000, 'CASH', 'FACTURE')).toBe(750); // 1.5%
  });
});

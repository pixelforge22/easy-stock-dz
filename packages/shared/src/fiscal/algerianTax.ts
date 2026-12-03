import {
  ComputedSalesLine,
  DocumentType,
  InvoiceComputationResult,
  PaymentMethod,
  SalesLineInput,
  TaxRegime,
  TimbreBracket,
} from '../types/domain.js';
import { dzdToArabicWords, dzdToFrenchWords } from './tafqit.js';

/**
 * Default configurable Algerian Timbre Fiscal brackets (cash payments only).
 * Businesses can customize brackets in Settings if Finance Law rates change.
 */
export const DEFAULT_ALGERIAN_TIMBRE_BRACKETS: TimbreBracket[] = [
  {
    minAmountDzd: 0,
    maxAmountDzd: 300,
    ratePercent: 0,
    minStampDzd: 0,
    maxStampDzd: 0,
  },
  {
    minAmountDzd: 300.01,
    maxAmountDzd: 30000,
    ratePercent: 1,
    minStampDzd: 5,
    maxStampDzd: null,
  },
  {
    minAmountDzd: 30000.01,
    maxAmountDzd: 100000,
    ratePercent: 1.5,
    minStampDzd: 300,
    maxStampDzd: null,
  },
  {
    minAmountDzd: 100000.01,
    maxAmountDzd: null,
    ratePercent: 2,
    minStampDzd: 1500,
    maxStampDzd: null,
  },
];

export function roundDzd(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatDzd(value: number, locale: 'ar-DZ' | 'fr-DZ' = 'fr-DZ'): string {
  const formatted = new Intl.NumberFormat(locale === 'ar-DZ' ? 'ar-DZ' : 'fr-DZ', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundDzd(value));

  return locale === 'ar-DZ' ? `${formatted} د.ج` : `${formatted} DA`;
}

/**
 * Computes Algerian fiscal stamp duty (Droit de Timbre).
 * Only applies to CASH payments on commercial invoices / tickets when enabled;
 * electronic, check, bank transfer, or credit payments incur 0 DZD stamp duty.
 */
export function calculateTimbreFiscal(
  amountTtcDzd: number,
  paymentMethod: PaymentMethod,
  documentType: DocumentType,
  brackets: TimbreBracket[] = DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
  applyStampToPosTicket = false,
): number {
  if (paymentMethod !== 'CASH') return 0;
  if (documentType === 'DEVIS' || documentType === 'BON_LIVRAISON' || documentType === 'AVOIR') {
    return 0;
  }
  if (documentType === 'POS_TICKET' && !applyStampToPosTicket) {
    return 0;
  }
  if (amountTtcDzd <= 0) return 0;

  const matched = brackets.find(
    (b) =>
      amountTtcDzd >= b.minAmountDzd &&
      (b.maxAmountDzd === null || amountTtcDzd <= b.maxAmountDzd),
  );

  if (!matched || matched.ratePercent <= 0) return 0;

  let rawStamp = Math.ceil((amountTtcDzd * matched.ratePercent) / 100);
  if (rawStamp < matched.minStampDzd) {
    rawStamp = matched.minStampDzd;
  }
  if (matched.maxStampDzd !== null && rawStamp > matched.maxStampDzd) {
    rawStamp = matched.maxStampDzd;
  }

  return roundDzd(rawStamp);
}

export interface ComputeInvoiceOptions {
  lines: SalesLineInput[];
  taxRegime: TaxRegime;
  paymentMethod: PaymentMethod;
  documentType: DocumentType;
  timbreBrackets?: TimbreBracket[];
  applyStampToPosTicket?: boolean;
}

export function calculateInvoiceTotals(options: ComputeInvoiceOptions): InvoiceComputationResult {
  const {
    lines,
    taxRegime,
    paymentMethod,
    documentType,
    timbreBrackets = DEFAULT_ALGERIAN_TIMBRE_BRACKETS,
    applyStampToPosTicket = false,
  } = options;

  const tvaBuckets = new Map<number, { baseHtDzd: number; tvaAmountDzd: number }>();

  const computedLines: ComputedSalesLine[] = lines.map((line) => {
    const discountPercent = Math.min(100, Math.max(0, line.discountPercent ?? 0));
    const modifierSum = (line.modifiers ?? []).reduce((sum, mod) => sum + mod.priceDzd, 0);
    const effectiveUnitPrice = roundDzd(line.unitPriceHtDzd + modifierSum);

    const grossHtDzd = roundDzd(effectiveUnitPrice * line.quantity);
    const discountAmountDzd = roundDzd((grossHtDzd * discountPercent) / 100);
    const netHtDzd = roundDzd(grossHtDzd - discountAmountDzd);

    // IFU businesses are prohibited from charging or displaying TVA on invoices.
    const appliedTvaRate = taxRegime === 'IFU' ? 0 : line.tvaRate;
    const tvaAmountDzd = roundDzd((netHtDzd * appliedTvaRate) / 100);
    const totalTtcDzd = roundDzd(netHtDzd + tvaAmountDzd);

    const lineCostDzd = roundDzd(line.wacCostDzd * line.quantity);
    const estimatedProfitDzd = roundDzd(netHtDzd - lineCostDzd);

    if (appliedTvaRate > 0) {
      const existing = tvaBuckets.get(appliedTvaRate) ?? { baseHtDzd: 0, tvaAmountDzd: 0 };
      tvaBuckets.set(appliedTvaRate, {
        baseHtDzd: roundDzd(existing.baseHtDzd + netHtDzd),
        tvaAmountDzd: roundDzd(existing.tvaAmountDzd + tvaAmountDzd),
      });
    }

    return {
      ...line,
      discountPercent,
      grossHtDzd,
      discountAmountDzd,
      netHtDzd,
      appliedTvaRate,
      tvaAmountDzd,
      totalTtcDzd,
      estimatedProfitDzd,
    };
  });

  const totalHtDzd = roundDzd(computedLines.reduce((sum, l) => sum + l.netHtDzd, 0));
  const totalDiscountDzd = roundDzd(computedLines.reduce((sum, l) => sum + l.discountAmountDzd, 0));
  const totalTvaDzd = roundDzd(computedLines.reduce((sum, l) => sum + l.tvaAmountDzd, 0));
  const subtotalTtcDzd = roundDzd(totalHtDzd + totalTvaDzd);
  const timbreFiscalDzd = calculateTimbreFiscal(
    subtotalTtcDzd,
    paymentMethod,
    documentType,
    timbreBrackets,
    applyStampToPosTicket,
  );
  const netPayableDzd = roundDzd(subtotalTtcDzd + timbreFiscalDzd);
  const estimatedProfitDzd = roundDzd(
    computedLines.reduce((sum, l) => sum + l.estimatedProfitDzd, 0),
  );

  const tvaBreakdown = Array.from(tvaBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([rate, data]) => ({
      rate,
      baseHtDzd: data.baseHtDzd,
      tvaAmountDzd: data.tvaAmountDzd,
    }));

  return {
    taxRegime,
    paymentMethod,
    documentType,
    lines: computedLines,
    totalHtDzd,
    totalDiscountDzd,
    tvaBreakdown,
    totalTvaDzd,
    subtotalTtcDzd,
    timbreFiscalDzd,
    netPayableDzd,
    estimatedProfitDzd,
    amountInWordsAr: dzdToArabicWords(netPayableDzd),
    amountInWordsFr: dzdToFrenchWords(netPayableDzd),
  };
}

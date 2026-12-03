import { roundDzd } from '../fiscal/algerianTax.js';

export interface WacUpdateInput {
  currentQty: number;
  currentWacDzd: number;
  incomingQty: number;
  incomingUnitCostDzd: number;
}

/**
 * Computes Weighted Average Cost (WAC / CUMP - Coût Unitaire Moyen Pondéré).
 * If current quantity is <= 0 (e.g. negative stock recovery), resets WAC to incoming cost.
 */
export function calculateNewWac(input: WacUpdateInput): number {
  const { currentQty, currentWacDzd, incomingQty, incomingUnitCostDzd } = input;
  if (incomingQty <= 0) {
    return roundDzd(Math.max(0, currentWacDzd));
  }
  if (currentQty <= 0) {
    return roundDzd(Math.max(0, incomingUnitCostDzd));
  }

  const totalQty = currentQty + incomingQty;
  const totalValue = currentQty * currentWacDzd + incomingQty * incomingUnitCostDzd;
  return roundDzd(totalValue / totalQty);
}

export function calculateMarginPercent(sellingPriceHtDzd: number, wacCostDzd: number): number {
  if (sellingPriceHtDzd <= 0) return 0;
  return roundDzd(((sellingPriceHtDzd - wacCostDzd) / sellingPriceHtDzd) * 100);
}

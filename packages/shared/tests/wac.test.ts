import { describe, expect, it } from 'vitest';
import { calculateMarginPercent, calculateNewWac } from '../src/inventory/wac.js';

describe('Weighted Average Cost (WAC / CUMP)', () => {
  it('calculates exact weighted average cost across purchases', () => {
    const wac = calculateNewWac({
      currentQty: 10,
      currentWacDzd: 1000,
      incomingQty: 5,
      incomingUnitCostDzd: 1300,
    });
    expect(wac).toBe(1100);
    expect(calculateMarginPercent(1500, wac)).toBe(26.67);
  });

  it('resets WAC to incoming cost when current stock is zero or negative', () => {
    expect(
      calculateNewWac({
        currentQty: 0,
        currentWacDzd: 900,
        incomingQty: 4,
        incomingUnitCostDzd: 1250,
      }),
    ).toBe(1250);
  });
});

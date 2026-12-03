import { describe, expect, it } from 'vitest';
import {
  buildInstallmentReminderMessage,
  evaluateInstallmentStatus,
  generateInstallmentSchedule,
} from '../src/finance/installments.js';

describe('Installment Schedule Engine', () => {
  it('allocates rounding remainder to last installment so sum matches financed amount', () => {
    const { financedAmountDzd, schedule } = generateInstallmentSchedule({
      totalAmountDzd: 10000,
      downPaymentDzd: 2000,
      installmentCount: 3,
      frequency: 'MONTHLY',
      startDateIso: '2026-01-15',
    });

    expect(financedAmountDzd).toBe(8000);
    expect(schedule).toHaveLength(3);
    const total = schedule.reduce((s, item) => s + item.amountDzd, 0);
    expect(Math.round(total * 100) / 100).toBe(8000);
    expect(schedule[0].dueDateIso).toBe('2026-02-15');
    expect(schedule[2].dueDateIso).toBe('2026-04-15');
  });

  it('detects overdue status and builds Arabic/French reminders', () => {
    expect(
      evaluateInstallmentStatus(
        { amountDzd: 2500, paidDzd: 500, dueDateIso: '2026-01-10' },
        '2026-02-01',
      ),
    ).toBe('OVERDUE');

    const msgAr = buildInstallmentReminderMessage({
      customerName: 'أحمد',
      businessName: 'متجر النور',
      remainingDzd: 2000,
      dueDateIso: '2026-02-01',
      lang: 'ar',
    });
    expect(msgAr).toContain('أحمد');
    expect(msgAr).toContain('2000.00 د.ج');
  });
});

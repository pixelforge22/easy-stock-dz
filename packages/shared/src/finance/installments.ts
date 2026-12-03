import { roundDzd } from '../fiscal/algerianTax.js';
import { InstallmentPlanInput, InstallmentScheduleItem } from '../types/domain.js';

function addPeriodIso(dateIso: string, frequency: 'WEEKLY' | 'MONTHLY', step: number): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid startDateIso: ${dateIso}`);
  }
  const next = new Date(date);
  if (frequency === 'WEEKLY') {
    next.setUTCDate(next.getUTCDate() + step * 7);
  } else {
    next.setUTCMonth(next.getUTCMonth() + step);
  }
  return next.toISOString().slice(0, 10);
}

export function generateInstallmentSchedule(
  input: InstallmentPlanInput,
): {
  financedAmountDzd: number;
  schedule: InstallmentScheduleItem[];
} {
  const { totalAmountDzd, downPaymentDzd, installmentCount, frequency, startDateIso } = input;

  if (installmentCount < 1) {
    throw new Error('installmentCount must be at least 1');
  }
  if (downPaymentDzd < 0 || downPaymentDzd > totalAmountDzd) {
    throw new Error('downPaymentDzd must be between 0 and totalAmountDzd');
  }

  const financedAmountDzd = roundDzd(totalAmountDzd - downPaymentDzd);
  if (financedAmountDzd === 0) {
    return { financedAmountDzd: 0, schedule: [] };
  }

  const totalCentimes = Math.round(financedAmountDzd * 100);
  const baseCentimes = Math.floor(totalCentimes / installmentCount);
  const remainderCentimes = totalCentimes - baseCentimes * installmentCount;

  const schedule: InstallmentScheduleItem[] = [];
  for (let i = 0; i < installmentCount; i++) {
    // Allocate any rounding remainder to the final installment
    const itemCentimes = i === installmentCount - 1 ? baseCentimes + remainderCentimes : baseCentimes;
    schedule.push({
      sequenceNumber: i + 1,
      dueDateIso: addPeriodIso(startDateIso, frequency, i + 1),
      amountDzd: itemCentimes / 100,
      paidDzd: 0,
      status: 'PENDING',
    });
  }

  return { financedAmountDzd, schedule };
}

export function evaluateInstallmentStatus(
  item: Pick<InstallmentScheduleItem, 'amountDzd' | 'paidDzd' | 'dueDateIso'>,
  todayIso: string,
): InstallmentScheduleItem['status'] {
  if (roundDzd(item.paidDzd) >= roundDzd(item.amountDzd)) {
    return 'PAID';
  }
  if (item.dueDateIso < todayIso) {
    return 'OVERDUE';
  }
  if (item.paidDzd > 0) {
    return 'PARTIAL';
  }
  return 'PENDING';
}

export function buildInstallmentReminderMessage(params: {
  customerName: string;
  businessName: string;
  remainingDzd: number;
  dueDateIso: string;
  lang: 'ar' | 'fr';
}): string {
  const { customerName, businessName, remainingDzd, dueDateIso, lang } = params;
  const formatted = roundDzd(remainingDzd).toFixed(2);
  if (lang === 'ar') {
    return `السلام عليكم ${customerName}، نذكركم من ${businessName} بموعد استحقاق القسط البالغ ${formatted} د.ج بتاريخ ${dueDateIso}. شكراً لتعاملكم معنا.`;
  }
  return `Bonjour ${customerName}, rappel de ${businessName} concernant votre échéance de ${formatted} DA prévue le ${dueDateIso}. Merci pour votre confiance.`;
}

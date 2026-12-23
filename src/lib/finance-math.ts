export type TransactionType = 'income' | 'expense' | 'transfer';

export interface BalanceDelta {
  sourceDelta: number;
  targetDelta: number;
}

export interface DailyDormBudgetParams {
  availableBalance: number;
  spentToday: number;
  today: Date;
}

export type DailyDormBudgetStatus = 'safe' | 'warning' | 'over';

export interface DailyDormBudgetResult {
  remainingDaysInMonth: number;
  dailyQuota: number;
  remainingToday: number;
  status: DailyDormBudgetStatus;
}

/** Compute signed wallet balance deltas for an income, expense, or transfer transaction. */
export function calculateBalanceDelta(type: TransactionType, amount: number): BalanceDelta {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('Transaction amount must be a positive finite number');
  }

  switch (type) {
    case 'income':
      return { sourceDelta: amount, targetDelta: 0 };
    case 'expense':
      return { sourceDelta: -amount, targetDelta: 0 };
    case 'transfer':
      return { sourceDelta: -amount, targetDelta: amount };
  }
}

/** Split `totalAmount` across `participantCount` shares in exact satang without rounding loss. */
export function calculateSplitAmounts(totalAmount: number, participantCount: number): number[] {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new Error('Total amount must be a positive finite number');
  }
  if (!Number.isInteger(participantCount) || participantCount <= 0) {
    throw new Error('Participant count must be a positive integer');
  }

  const totalSatang = Math.round(totalAmount * 100);
  if (totalSatang <= 0) {
    throw new Error('Total amount must be at least 0.01');
  }
  const base = Math.floor(totalSatang / participantCount);
  const remainder = totalSatang % participantCount;

  return Array.from({ length: participantCount }, (_, index) => {
    const satang = base + (index < remainder ? 1 : 0);
    return satang / 100;
  });
}

/** Calculate remaining days in the UTC month, daily dorm quota, remaining budget today, and status. */
export function calculateDailyDormBudget({
  availableBalance,
  spentToday,
  today,
}: DailyDormBudgetParams): DailyDormBudgetResult {
  const y = today.getUTCFullYear();
  const m = today.getUTCMonth();
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const remainingDaysInMonth = Math.max(1, lastDay - today.getUTCDate() + 1);

  const dailyQuota = Math.round(((availableBalance + spentToday) / remainingDaysInMonth) * 100) / 100;
  const remainingToday = Math.round((dailyQuota - spentToday) * 100) / 100;

  let status: DailyDormBudgetStatus = 'safe';
  if (remainingToday < 0) {
    status = 'over';
  } else if (remainingToday <= dailyQuota * 0.2) {
    status = 'warning';
  }

  return {
    remainingDaysInMonth,
    dailyQuota,
    remainingToday,
    status,
  };
}

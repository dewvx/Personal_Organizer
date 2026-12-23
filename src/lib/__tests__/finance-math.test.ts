import { describe, expect, it } from 'bun:test';
import {
  calculateBalanceDelta,
  calculateDailyDormBudget,
  calculateSplitAmounts,
} from '../finance-math';
import { formatBaht, toIsoDateString } from '../format';

describe('finance-math', () => {
  describe('calculateBalanceDelta', () => {
    it('computes source and target wallet deltas for income, expense, and transfer', () => {
      expect(calculateBalanceDelta('expense', 150)).toEqual({ sourceDelta: -150, targetDelta: 0 });
      expect(calculateBalanceDelta('income', 500)).toEqual({ sourceDelta: 500, targetDelta: 0 });
      expect(calculateBalanceDelta('transfer', 300)).toEqual({ sourceDelta: -300, targetDelta: 300 });
    });

    it('throws for non-positive or non-finite amounts', () => {
      expect(() => calculateBalanceDelta('expense', 0)).toThrow();
      expect(() => calculateBalanceDelta('income', -10)).toThrow();
      expect(() => calculateBalanceDelta('transfer', Number.NaN)).toThrow();
      expect(() => calculateBalanceDelta('expense', Number.POSITIVE_INFINITY)).toThrow();
    });
  });

  describe('calculateSplitAmounts', () => {
    it('splits 100 across 3 participants with zero satang loss (Review Focus #1)', () => {
      const shares = calculateSplitAmounts(100, 3);
      expect(shares).toEqual([33.34, 33.33, 33.33]);
      const total = Math.round(shares.reduce((s, n) => s + n, 0) * 100) / 100;
      expect(total).toBe(100);
    });

    it('distributes odd satang across initial participants without losing precision', () => {
      expect(calculateSplitAmounts(100, 4)).toEqual([25, 25, 25, 25]);
      expect(calculateSplitAmounts(0.05, 3)).toEqual([0.02, 0.02, 0.01]);
    });

    it('throws for invalid totalAmount or participantCount', () => {
      expect(() => calculateSplitAmounts(0, 3)).toThrow();
      expect(() => calculateSplitAmounts(0.004, 2)).toThrow();
      expect(() => calculateSplitAmounts(-50, 2)).toThrow();
      expect(() => calculateSplitAmounts(Number.NaN, 2)).toThrow();
      expect(() => calculateSplitAmounts(100, 0)).toThrow();
      expect(() => calculateSplitAmounts(100, -2)).toThrow();
      expect(() => calculateSplitAmounts(100, 2.5)).toThrow();
    });
  });

  describe('calculateDailyDormBudget', () => {
    it('calculates daily dorm budget quota and over-budget status', () => {
      const result = calculateDailyDormBudget({
        availableBalance: 3000,
        spentToday: 350,
        today: new Date('2026-12-22T10:00:00.000Z'), // 10 days left inclusive (22..31)
      });
      expect(result.remainingDaysInMonth).toBe(10);
      expect(result.dailyQuota).toBe(335); // (3000 + 350) / 10
      expect(result.remainingToday).toBe(-15);
      expect(result.status).toBe('over');
    });

    it('returns safe status when remainingToday exceeds 20% of dailyQuota', () => {
      const safeResult = calculateDailyDormBudget({
        availableBalance: 950,
        spentToday: 50,
        today: new Date('2026-12-22T10:00:00.000Z'), // 10 days left -> quota 100, remaining 50
      });
      expect(safeResult.remainingDaysInMonth).toBe(10);
      expect(safeResult.dailyQuota).toBe(100);
      expect(safeResult.remainingToday).toBe(50);
      expect(safeResult.status).toBe('safe');
    });

    it('returns warning status when 0 <= remainingToday <= 20% of dailyQuota', () => {
      const zeroRemaining = calculateDailyDormBudget({
        availableBalance: 900,
        spentToday: 100,
        today: new Date('2026-12-22T10:00:00.000Z'), // quota 100, remaining 0
      });
      expect(zeroRemaining.remainingToday).toBe(0);
      expect(zeroRemaining.status).toBe('warning');

      const boundaryResult = calculateDailyDormBudget({
        availableBalance: 920,
        spentToday: 80,
        today: new Date('2026-12-22T10:00:00.000Z'), // quota 100, remaining 20 (exact 20%)
      });
      expect(boundaryResult.dailyQuota).toBe(100);
      expect(boundaryResult.remainingToday).toBe(20);
      expect(boundaryResult.status).toBe('warning');
    });

    it('handles the last day of month and leap-year February in UTC', () => {
      const dec31 = calculateDailyDormBudget({
        availableBalance: 200,
        spentToday: 50,
        today: new Date('2026-12-31T23:59:59.000Z'),
      });
      expect(dec31.remainingDaysInMonth).toBe(1);
      expect(dec31.dailyQuota).toBe(250);
      expect(dec31.remainingToday).toBe(200);
      expect(dec31.status).toBe('safe');

      const leapFeb = calculateDailyDormBudget({
        availableBalance: 200,
        spentToday: 0,
        today: new Date('2024-02-28T10:00:00.000Z'),
      });
      expect(leapFeb.remainingDaysInMonth).toBe(2); // 28, 29
      expect(leapFeb.dailyQuota).toBe(100);
    });
  });

  describe('format utilities', () => {
    it('formats Thai Baht currency and ISO date strings', () => {
      const formatted = formatBaht(1234.5);
      expect(formatted).toContain('฿');
      expect(formatted).toContain('1,234.5');
      expect(formatBaht(0)).toContain('0');
      expect(toIsoDateString(new Date('2026-12-22T15:30:00.000Z'))).toBe('2026-12-22');
    });
  });
});

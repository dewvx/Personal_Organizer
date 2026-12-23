import { describe, expect, it } from 'bun:test';
import { summarizeEntryItems } from '../entry-math';

describe('entry-math', () => {
  describe('summarizeEntryItems', () => {
    it('returns zeroes when items array is empty', () => {
      expect(summarizeEntryItems([])).toEqual({
        totalAmount: 0,
        completedCount: 0,
        totalCount: 0,
        progressPercent: 0,
      });
    });

    it('sums item amounts in satang without floating-point drift and computes 50% progress', () => {
      const summary = summarizeEntryItems([
        { amount: 0.1, quantity: 1, isCompleted: true },
        { amount: 0.2, quantity: 2, isCompleted: false },
      ]);

      expect(summary).toEqual({
        totalAmount: 0.3,
        completedCount: 1,
        totalCount: 2,
        progressPercent: 50,
      });
    });

    it('returns 100% when all items are completed and rounds non-even ratios', () => {
      expect(
        summarizeEntryItems([
          { amount: 125.5, quantity: 1, isCompleted: true },
          { amount: 74.5, quantity: 1, isCompleted: true },
        ])
      ).toEqual({
        totalAmount: 200,
        completedCount: 2,
        totalCount: 2,
        progressPercent: 100,
      });

      expect(
        summarizeEntryItems([
          { amount: 10, quantity: 1, isCompleted: true },
          { amount: 20, quantity: 1, isCompleted: false },
          { amount: 30, quantity: 1, isCompleted: false },
        ])
      ).toEqual({
        totalAmount: 60,
        completedCount: 1,
        totalCount: 3,
        progressPercent: 33,
      });

      expect(
        summarizeEntryItems([
          { amount: 10, quantity: 1, isCompleted: true },
          { amount: 20, quantity: 1, isCompleted: true },
          { amount: 30, quantity: 1, isCompleted: false },
        ])
      ).toEqual({
        totalAmount: 60,
        completedCount: 2,
        totalCount: 3,
        progressPercent: 67,
      });
    });

    it('treats non-finite item amounts safely as 0', () => {
      expect(
        summarizeEntryItems([
          { amount: Number.NaN, quantity: 1, isCompleted: false },
          { amount: Number.POSITIVE_INFINITY, quantity: 1, isCompleted: true },
          { amount: 45.25, quantity: 1, isCompleted: false },
        ])
      ).toEqual({
        totalAmount: 45.25,
        completedCount: 1,
        totalCount: 3,
        progressPercent: 33,
      });
    });
  });
});

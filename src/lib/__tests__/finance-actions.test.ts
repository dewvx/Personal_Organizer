import { describe, expect, it } from 'bun:test';
import {
  computeDeleteReversalDeltas,
  validateTransactionPayload,
} from '../finance-validation';

describe('finance-validation', () => {
  describe('validateTransactionPayload', () => {
    it('accepts valid expense, income, and transfer payloads', () => {
      const expense = validateTransactionPayload({
        type: 'expense',
        amount: 120.5,
        walletId: 'wallet_1',
        categoryId: 'cat_food',
        merchant: '  ร้านข้าวแกง  ',
        note: '  มื้อกลางวัน  ',
        transactionDate: '2026-12-16',
      });
      expect(expense.ok).toBe(true);
      if (expense.ok) {
        expect(expense.data.type).toBe('expense');
        expect(expense.data.amount).toBe(120.5);
        expect(expense.data.walletId).toBe('wallet_1');
        expect(expense.data.merchant).toBe('ร้านข้าวแกง');
        expect(expense.data.note).toBe('มื้อกลางวัน');
      }

      const income = validateTransactionPayload({
        type: 'income',
        amount: 15000,
        walletId: 'wallet_bank',
        transactionDate: '2024-02-29',
      });
      expect(income.ok).toBe(true);

      const transfer = validateTransactionPayload({
        type: 'transfer',
        amount: 500,
        walletId: 'wallet_bank',
        toWalletId: 'wallet_cash',
        transactionDate: '2026-12-16',
      });
      expect(transfer.ok).toBe(true);
      if (transfer.ok) {
        expect(transfer.data.toWalletId).toBe('wallet_cash');
      }
    });

    it('rejects transfer when toWalletId is missing, empty, or equals walletId', () => {
      const missingTarget = validateTransactionPayload({
        type: 'transfer',
        amount: 300,
        walletId: 'wallet_1',
        transactionDate: '2026-12-16',
      });
      expect(missingTarget.ok).toBe(false);

      const emptyTarget = validateTransactionPayload({
        type: 'transfer',
        amount: 300,
        walletId: 'wallet_1',
        toWalletId: '   ',
        transactionDate: '2026-12-16',
      });
      expect(emptyTarget.ok).toBe(false);

      const nullTarget = validateTransactionPayload({
        type: 'transfer',
        amount: 300,
        walletId: 'wallet_1',
        toWalletId: null,
        transactionDate: '2026-12-16',
      });
      expect(nullTarget.ok).toBe(false);

      const selfTransfer = validateTransactionPayload({
        type: 'transfer',
        amount: 300,
        walletId: 'wallet_1',
        toWalletId: 'wallet_1',
        transactionDate: '2026-12-16',
      });
      expect(selfTransfer.ok).toBe(false);
    });

    it('rejects non-positive, NaN, and Infinity amounts', () => {
      for (const amount of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
        const result = validateTransactionPayload({
          type: 'expense',
          amount,
          walletId: 'wallet_1',
          transactionDate: '2026-12-16',
        });
        expect(result.ok).toBe(false);
      }
    });

    it('rejects sub-satang amounts and normalizes amounts to satang precision', () => {
      const subSatang = validateTransactionPayload({
        type: 'expense',
        amount: 0.004,
        walletId: 'wallet_1',
        transactionDate: '2026-12-16',
      });
      expect(subSatang.ok).toBe(false);

      const normalized = validateTransactionPayload({
        type: 'expense',
        amount: 10.004,
        walletId: 'wallet_1',
        transactionDate: '2026-12-16',
      });
      expect(normalized.ok).toBe(true);
      if (normalized.ok) {
        expect(normalized.data.amount).toBe(10);
      }
    });

    it('rejects invalid transactionDate formats and impossible calendar dates', () => {
      const badDates = [
        'not-a-date',
        '2026/12/16',
        '16-12-2026',
        '2026-02-30',
        '2026-02-29',
        '2026-04-31',
        '2026-13-01',
        '2026-00-10',
      ];
      for (const transactionDate of badDates) {
        const result = validateTransactionPayload({
          type: 'expense',
          amount: 50,
          walletId: 'wallet_1',
          transactionDate,
        });
        expect(result.ok).toBe(false);
      }
    });

    it('rejects missing walletId or oversized merchant/note fields', () => {
      const missingWallet = validateTransactionPayload({
        type: 'expense',
        amount: 50,
        walletId: '',
        transactionDate: '2026-12-16',
      });
      expect(missingWallet.ok).toBe(false);

      const longMerchant = validateTransactionPayload({
        type: 'expense',
        amount: 50,
        walletId: 'wallet_1',
        merchant: 'a'.repeat(256),
        transactionDate: '2026-12-16',
      });
      expect(longMerchant.ok).toBe(false);

      const longNote = validateTransactionPayload({
        type: 'expense',
        amount: 50,
        walletId: 'wallet_1',
        note: 'a'.repeat(1001),
        transactionDate: '2026-12-16',
      });
      expect(longNote.ok).toBe(false);
    });
  });

  describe('computeDeleteReversalDeltas', () => {
    it('returns exact negated deltas for expense, income, and transfer without -0', () => {
      expect(computeDeleteReversalDeltas('expense', 150)).toEqual({
        sourceDelta: 150,
        targetDelta: 0,
      });
      expect(computeDeleteReversalDeltas('income', 500)).toEqual({
        sourceDelta: -500,
        targetDelta: 0,
      });
      expect(computeDeleteReversalDeltas('transfer', 300)).toEqual({
        sourceDelta: 300,
        targetDelta: -300,
      });
    });
  });
});

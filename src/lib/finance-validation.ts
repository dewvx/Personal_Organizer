import { z } from 'zod';
import {
  calculateBalanceDelta,
  type BalanceDelta,
  type TransactionType,
} from '@/lib/finance-math';

/** Check that a string matches YYYY-MM-DD and represents a real UTC calendar date. */
function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const optionalTrimmedString = (maxLength: number, maxError: string) =>
  z.string().trim().max(maxLength, maxError).nullable().optional();

export const createTransactionSchema = z
  .object({
    type: z.enum(['income', 'expense', 'transfer'], {
      errorMap: () => ({ message: 'ประเภทรายการไม่ถูกต้อง' }),
    }),
    amount: z
      .number({ invalid_type_error: 'กรุณาระบุจำนวนเงินที่ถูกต้อง' })
      .finite('จำนวนเงินต้องเป็นตัวเลขที่ถูกต้อง')
      .positive('ยอดเงินต้องมากกว่า 0'),
    walletId: z.string().trim().min(1, 'กรุณาเลือกกระเป๋าเงิน'),
    toWalletId: z.string().trim().nullable().optional(),
    categoryId: z.string().trim().nullable().optional(),
    merchant: optionalTrimmedString(255, 'ชื่อร้านค้าต้องไม่เกิน 255 ตัวอักษร'),
    note: optionalTrimmedString(1000, 'หมายเหตุต้องไม่เกิน 1,000 ตัวอักษร'),
    transactionDate: z
      .string()
      .trim()
      .refine(isValidIsoCalendarDate, 'รูปแบบวันที่ไม่ถูกต้อง'),
  })
  .superRefine((data, ctx) => {
    if (data.type !== 'transfer') {
      return;
    }

    const targetId = data.toWalletId?.trim() ?? '';
    if (!targetId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toWalletId'],
        message: 'กรุณาเลือกกระเป๋าเงินปลายทาง',
      });
      return;
    }

    if (targetId === data.walletId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toWalletId'],
        message: 'ไม่สามารถโอนเข้ากระเป๋าเงินเดียวกันได้',
      });
    }
  });

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

/** Validate and normalize a raw transaction creation payload. */
export function validateTransactionPayload(
  raw: unknown
): { ok: true; data: CreateTransactionInput } | { ok: false; error: string } {
  const parsed = createTransactionSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'ข้อมูลรายการไม่ถูกต้อง',
    };
  }

  const satang = Math.round(parsed.data.amount * 100);
  if (satang <= 0) {
    return {
      ok: false,
      error: 'ยอดเงินต้องมากกว่า 0',
    };
  }

  return { ok: true, data: { ...parsed.data, amount: satang / 100 } };
}

function negateWithoutNegativeZero(delta: number): number {
  return delta === 0 ? 0 : -delta;
}

/** Compute wallet balance reversal deltas needed when deleting an existing transaction. */
export function computeDeleteReversalDeltas(
  type: TransactionType,
  amount: number
): BalanceDelta {
  const { sourceDelta, targetDelta } = calculateBalanceDelta(type, amount);
  return {
    sourceDelta: negateWithoutNegativeZero(sourceDelta),
    targetDelta: negateWithoutNegativeZero(targetDelta),
  };
}

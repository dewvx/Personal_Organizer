'use server';

import { Prisma } from '@prisma/client';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { calculateBalanceDelta } from '@/lib/finance-math';
import {
  computeDeleteReversalDeltas,
  validateTransactionPayload,
  type CreateTransactionInput,
} from '@/lib/finance-validation';
import { prisma } from '@/lib/prisma';

export type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

const UNAUTHENTICATED_ERROR = 'กรุณาเข้าสู่ระบบก่อนทำรายการ';
const DEFAULT_COLOR = '#6366F1';
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const createWalletSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อกระเป๋าเงิน')
    .max(80, 'ชื่อกระเป๋าเงินต้องไม่เกิน 80 ตัวอักษร'),
  type: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุประเภทกระเป๋าเงิน')
    .max(30, 'ประเภทกระเป๋าเงินต้องไม่เกิน 30 ตัวอักษร'),
  balance: z
    .number({ invalid_type_error: 'กรุณาระบุยอดเงินเริ่มต้นที่ถูกต้อง' })
    .finite('ยอดเงินเริ่มต้นต้องเป็นตัวเลขที่ถูกต้อง')
    .min(0, 'ยอดเงินเริ่มต้นต้องไม่ติดลบ'),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'รูปแบบสีไม่ถูกต้อง')
    .optional(),
});

const createCategorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อหมวดหมู่')
    .max(80, 'ชื่อหมวดหมู่ต้องไม่เกิน 80 ตัวอักษร'),
  type: z.enum(['expense', 'income', 'general'], {
    errorMap: () => ({ message: 'ประเภทหมวดหมู่ไม่ถูกต้อง' }),
  }),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'รูปแบบสีไม่ถูกต้อง')
    .optional(),
  monthlyBudget: z
    .number({ invalid_type_error: 'งบประมาณต้องเป็นตัวเลข' })
    .finite('งบประมาณต้องเป็นตัวเลขที่ถูกต้อง')
    .min(0, 'งบประมาณต้องไม่ติดลบ')
    .nullable()
    .optional(),
});

const upsertMonthlyBudgetSchema = z.object({
  categoryId: z.string().trim().nullable(),
  yearMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'รูปแบบเดือนไม่ถูกต้อง (YYYY-MM)'),
  budgetAmount: z
    .number({ invalid_type_error: 'กรุณาระบุงบประมาณที่ถูกต้อง' })
    .finite('งบประมาณต้องเป็นตัวเลขที่ถูกต้อง')
    .min(0, 'งบประมาณต้องไม่ติดลบ'),
});

const idSchema = z.string().trim().min(1, 'รหัสอ้างอิงไม่ถูกต้อง');

async function getCurrentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

function isUniqueConstraintError(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError &&
    err.code === 'P2002'
  );
}

function balanceChangeData(delta: number): {
  balance: { increment: number } | { decrement: number };
} {
  return {
    balance:
      delta >= 0 ? { increment: delta } : { decrement: Math.abs(delta) },
  };
}

async function verifyOwnedWallet(
  walletId: string,
  userId: string,
  requireActive: boolean
): Promise<boolean> {
  const wallet = await prisma.wallet.findFirst({
    where: requireActive
      ? { id: walletId, userId, isArchived: false }
      : { id: walletId, userId },
    select: { id: true },
  });
  return wallet !== null;
}

async function verifyOwnedCategory(
  categoryId: string,
  userId: string
): Promise<boolean> {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: { id: true },
  });
  return category !== null;
}

function revalidateFinancePaths(): void {
  revalidatePath('/finance');
  revalidatePath('/dashboard');
}

/** Create a new user-owned wallet. */
export async function createWallet(input: {
  name: string;
  type: string;
  balance: number;
  color?: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsed = createWalletSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'ข้อมูลกระเป๋าเงินไม่ถูกต้อง',
      };
    }

    const wallet = await prisma.wallet.create({
      data: {
        userId,
        name: parsed.data.name,
        type: parsed.data.type,
        balance: parsed.data.balance,
        color: parsed.data.color ?? DEFAULT_COLOR,
      },
      select: { id: true },
    });

    revalidateFinancePaths();
    return { ok: true, data: { id: wallet.id } };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { ok: false, error: 'มีกระเป๋าเงินชื่อนี้อยู่แล้ว' };
    }
    console.error('[createWallet Error]:', err);
    return { ok: false, error: 'ไม่สามารถสร้างกระเป๋าเงินได้ กรุณาลองใหม่' };
  }
}

/** Archive an existing wallet owned by the authenticated user. */
export async function archiveWallet(walletId: string): Promise<ActionResult> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(walletId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบกระเป๋าเงินที่เลือก' };
    }

    const result = await prisma.wallet.updateMany({
      where: { id: parsedId.data, userId },
      data: { isArchived: true },
    });

    if (result.count !== 1) {
      return { ok: false, error: 'ไม่พบกระเป๋าเงินที่เลือก' };
    }

    revalidateFinancePaths();
    return { ok: true };
  } catch (err) {
    console.error('[archiveWallet Error]:', err);
    return { ok: false, error: 'ไม่สามารถเก็บถาวรกระเป๋าเงินได้ กรุณาลองใหม่' };
  }
}

/** Create a new user-owned category. */
export async function createCategory(input: {
  name: string;
  type: 'expense' | 'income' | 'general';
  color?: string;
  monthlyBudget?: number | null;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsed = createCategorySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'ข้อมูลหมวดหมู่ไม่ถูกต้อง',
      };
    }

    const category = await prisma.category.create({
      data: {
        userId,
        name: parsed.data.name,
        type: parsed.data.type,
        color: parsed.data.color ?? DEFAULT_COLOR,
        monthlyBudget: parsed.data.monthlyBudget ?? null,
      },
      select: { id: true },
    });

    revalidateFinancePaths();
    return { ok: true, data: { id: category.id } };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return { ok: false, error: 'มีหมวดหมู่ชื่อนี้อยู่แล้ว' };
    }
    console.error('[createCategory Error]:', err);
    return { ok: false, error: 'ไม่สามารถสร้างหมวดหมู่ได้ กรุณาลองใหม่' };
  }
}

/** Delete a category owned by the authenticated user. */
export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(categoryId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
    }

    const result = await prisma.category.deleteMany({
      where: { id: parsedId.data, userId },
    });

    if (result.count !== 1) {
      return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
    }

    revalidateFinancePaths();
    return { ok: true };
  } catch (err) {
    console.error('[deleteCategory Error]:', err);
    return { ok: false, error: 'ไม่สามารถลบหมวดหมู่ได้ กรุณาลองใหม่' };
  }
}

/** Create an income, expense, or transfer transaction and update wallet balances atomically. */
export async function createTransaction(
  input: CreateTransactionInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const validation = validateTransactionPayload(input);
    if (!validation.ok) {
      return { ok: false, error: validation.error };
    }

    const data = validation.data;
    const sourceOwned = await verifyOwnedWallet(data.walletId, userId, true);
    if (!sourceOwned) {
      return { ok: false, error: 'ไม่พบกระเป๋าเงินต้นทางที่เลือก' };
    }

    const targetWalletId =
      data.type === 'transfer' ? (data.toWalletId ?? null) : null;
    if (data.type === 'transfer') {
      if (!targetWalletId) {
        return { ok: false, error: 'กรุณาเลือกกระเป๋าเงินปลายทาง' };
      }
      const targetOwned = await verifyOwnedWallet(targetWalletId, userId, true);
      if (!targetOwned) {
        return { ok: false, error: 'ไม่พบกระเป๋าเงินปลายทางที่เลือก' };
      }
    }

    const normalizedCategoryId = data.categoryId?.trim() || null;
    if (normalizedCategoryId) {
      const categoryOwned = await verifyOwnedCategory(
        normalizedCategoryId,
        userId
      );
      if (!categoryOwned) {
        return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
      }
    }

    const { sourceDelta, targetDelta } = calculateBalanceDelta(
      data.type,
      data.amount
    );
    const parsedDate = new Date(`${data.transactionDate}T12:00:00.000Z`);

    const createdTx = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          userId,
          walletId: data.walletId,
          toWalletId: targetWalletId,
          categoryId: normalizedCategoryId,
          type: data.type,
          amount: data.amount,
          merchant: data.merchant || null,
          note: data.note || null,
          source: 'manual',
          transactionDate: parsedDate,
        },
        select: { id: true },
      });

      const sourceUpdate = await tx.wallet.updateMany({
        where: { id: data.walletId, userId, isArchived: false },
        data: balanceChangeData(sourceDelta),
      });
      if (sourceUpdate.count !== 1) {
        throw new Error('SOURCE_WALLET_UPDATE_FAILED');
      }

      if (data.type === 'transfer' && targetWalletId && targetDelta !== 0) {
        const targetUpdate = await tx.wallet.updateMany({
          where: { id: targetWalletId, userId, isArchived: false },
          data: balanceChangeData(targetDelta),
        });
        if (targetUpdate.count !== 1) {
          throw new Error('TARGET_WALLET_UPDATE_FAILED');
        }
      }

      return transaction;
    });

    revalidateFinancePaths();
    return { ok: true, data: { id: createdTx.id } };
  } catch (err) {
    console.error('[createTransaction Error]:', err);
    return { ok: false, error: 'ไม่สามารถบันทึกรายการได้ กรุณาลองใหม่' };
  }
}

/** Delete a transaction and atomically reverse affected wallet balances. */
export async function deleteTransaction(
  transactionId: string
): Promise<ActionResult> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(transactionId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการลบ' };
    }

    const deleted = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: { id: parsedId.data, userId },
        select: {
          id: true,
          type: true,
          amount: true,
          walletId: true,
          toWalletId: true,
        },
      });

      if (!existing) {
        return false;
      }

      const deleteResult = await tx.transaction.deleteMany({
        where: { id: parsedId.data, userId },
      });

      if (deleteResult.count !== 1) {
        return false;
      }

      const { sourceDelta, targetDelta } = computeDeleteReversalDeltas(
        existing.type,
        Number(existing.amount)
      );

      const sourceReversal = await tx.wallet.updateMany({
        where: { id: existing.walletId, userId },
        data: balanceChangeData(sourceDelta),
      });
      if (sourceReversal.count !== 1) {
        throw new Error('SOURCE_WALLET_REVERSAL_FAILED');
      }

      if (
        existing.type === 'transfer' &&
        existing.toWalletId &&
        targetDelta !== 0
      ) {
        await tx.wallet.updateMany({
          where: { id: existing.toWalletId, userId },
          data: balanceChangeData(targetDelta),
        });
      }

      return true;
    });

    if (!deleted) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการลบ' };
    }

    revalidateFinancePaths();
    return { ok: true };
  } catch (err) {
    console.error('[deleteTransaction Error]:', err);
    return { ok: false, error: 'ไม่สามารถลบรายการได้ กรุณาลองใหม่' };
  }
}

/** Create or update a monthly budget for the user overall or for a specific category. */
export async function upsertMonthlyBudget(input: {
  categoryId: string | null;
  yearMonth: string;
  budgetAmount: number;
}): Promise<ActionResult> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsed = upsertMonthlyBudgetSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'ข้อมูลงบประมาณไม่ถูกต้อง',
      };
    }

    const normalizedCategoryId = parsed.data.categoryId || null;
    if (normalizedCategoryId) {
      const categoryOwned = await verifyOwnedCategory(
        normalizedCategoryId,
        userId
      );
      if (!categoryOwned) {
        return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
      }
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.monthlyBudget.findFirst({
        where: {
          userId,
          categoryId: normalizedCategoryId,
          yearMonth: parsed.data.yearMonth,
        },
        select: { id: true },
      });

      if (existing) {
        await tx.monthlyBudget.update({
          where: { id: existing.id },
          data: { budgetAmount: parsed.data.budgetAmount },
        });
      } else {
        await tx.monthlyBudget.create({
          data: {
            userId,
            categoryId: normalizedCategoryId,
            yearMonth: parsed.data.yearMonth,
            budgetAmount: parsed.data.budgetAmount,
          },
        });
      }
    });

    revalidateFinancePaths();
    return { ok: true };
  } catch (err) {
    console.error('[upsertMonthlyBudget Error]:', err);
    return { ok: false, error: 'ไม่สามารถบันทึกงบประมาณได้ กรุณาลองใหม่' };
  }
}

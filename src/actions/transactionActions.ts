'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { slipItemSchema } from '@/lib/ai';

const saveScannedTransactionSchema = z.object({
  type: z.enum(['expense', 'income']),
  amount: z.number().positive('ยอดเงินต้องมากกว่า 0'),
  walletId: z.string().min(1, 'กรุณาเลือกกระเป๋าเงิน'),
  categoryId: z.string().nullable().optional(),
  merchant: z.string().trim().min(1, 'กรุณาระบุชื่อร้านค้าหรือผู้รับโอน').max(255),
  note: z.string().trim().max(1000).nullable().optional(),
  transactionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'รูปแบบวันที่ไม่ถูกต้อง'),
  referenceCode: z.string().trim().max(120).nullable().optional(),
  receiptHash: z.string().trim().max(128).nullable().optional(),
  items: z.array(slipItemSchema).optional(),
  alsoCreateEntry: z.boolean().optional(),
});

export type SaveScannedTransactionInput = z.infer<typeof saveScannedTransactionSchema>;

export async function saveScannedTransaction(
  rawInput: SaveScannedTransactionInput
): Promise<{ ok: true; transactionId: string } | { ok: false; error: string }> {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return { ok: false, error: 'กรุณาเข้าสู่ระบบก่อนทำรายการ' };
    }

    const parsed = saveScannedTransactionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง',
      };
    }

    const data = parsed.data;
    const userId = session.user.id;

    const wallet = await prisma.wallet.findFirst({
      where: { id: data.walletId, userId, isArchived: false },
      select: { id: true },
    });

    if (!wallet) {
      return { ok: false, error: 'ไม่พบกระเป๋าเงินที่เลือก' };
    }

    let verifiedCategoryId: string | null = null;
    if (data.categoryId) {
      const category = await prisma.category.findFirst({
        where: { id: data.categoryId, userId },
        select: { id: true },
      });
      if (!category) {
        return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
      }
      verifiedCategoryId = category.id;
    }

    const parsedDate = new Date(`${data.transactionDate}T12:00:00.000Z`);

    const createdTx = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          userId,
          walletId: wallet.id,
          categoryId: verifiedCategoryId,
          type: data.type,
          amount: data.amount,
          merchant: data.merchant,
          note: data.note || null,
          referenceCode: data.referenceCode || null,
          receiptHash: data.receiptHash || null,
          source: 'ai_slip',
          items: data.items && data.items.length > 0 ? data.items : undefined,
          transactionDate: parsedDate,
        },
        select: { id: true },
      });

      await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balance:
            data.type === 'expense'
              ? { decrement: data.amount }
              : { increment: data.amount },
        },
      });

      if (data.alsoCreateEntry && data.items && data.items.length > 0) {
        await tx.entry.create({
          data: {
            userId,
            categoryId: verifiedCategoryId,
            title: data.merchant,
            description: data.note || `บันทึกจากสแกนบิล (${data.transactionDate})`,
            entryDate: parsedDate,
            status: 'completed',
            amount: data.amount,
            tags: ['ai-slip'],
            items: {
              create: data.items.map((item, idx) => ({
                title: item.name,
                amount: item.totalPrice,
                quantity: Math.max(1, Math.round(item.quantity)),
                isCompleted: true,
                sortOrder: idx,
              })),
            },
          },
        });
      }

      return transaction;
    });

    revalidatePath('/dashboard');
    return { ok: true, transactionId: createdTx.id };
  } catch (err) {
    console.error('[saveScannedTransaction Error]:', err);
    return { ok: false, error: 'ไม่สามารถบันทึกรายการได้ กรุณาลองใหม่' };
  }
}

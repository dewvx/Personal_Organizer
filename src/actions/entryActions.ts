'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { summarizeEntryItems } from '@/lib/entry-math';
import { prisma } from '@/lib/prisma';

export type ActionResult<T = undefined> = T extends undefined
  ? { ok: true } | { ok: false; error: string }
  : { ok: true; data: T } | { ok: false; error: string };

const UNAUTHENTICATED_ERROR = 'กรุณาเข้าสู่ระบบก่อนทำรายการ';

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

const entryItemInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อรายการย่อย')
    .max(255, 'ชื่อรายการย่อยต้องไม่เกิน 255 ตัวอักษร'),
  amount: z
    .number({ invalid_type_error: 'จำนวนเงินของรายการย่อยไม่ถูกต้อง' })
    .finite('จำนวนเงินของรายการย่อยต้องเป็นตัวเลขที่ถูกต้อง')
    .min(0, 'จำนวนเงินของรายการย่อยต้องไม่ติดลบ'),
  quantity: z
    .number({ invalid_type_error: 'จำนวนต้องเป็นตัวเลข' })
    .int('จำนวนต้องเป็นจำนวนเต็ม')
    .min(1, 'จำนวนต้องอย่างน้อย 1')
    .max(99999, 'จำนวนมากเกินไป')
    .optional(),
});

const createEntrySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'กรุณาระบุชื่อรายการ')
    .max(255, 'ชื่อรายการต้องไม่เกิน 255 ตัวอักษร'),
  description: z
    .string()
    .trim()
    .max(1000, 'รายละเอียดต้องไม่เกิน 1,000 ตัวอักษร')
    .nullable()
    .optional(),
  categoryId: z.string().trim().nullable().optional(),
  dueDate: z
    .string()
    .trim()
    .nullable()
    .optional()
    .refine(
      (val) => !val || isValidIsoCalendarDate(val),
      'รูปแบบวันที่ครบกำหนดไม่ถูกต้อง (YYYY-MM-DD)'
    ),
  priority: z
    .enum(['low', 'medium', 'high', 'urgent'], {
      errorMap: () => ({ message: 'ระดับความสำคัญไม่ถูกต้อง' }),
    })
    .default('medium'),
  amount: z
    .number({ invalid_type_error: 'จำนวนเงินไม่ถูกต้อง' })
    .finite('จำนวนเงินต้องเป็นตัวเลขที่ถูกต้อง')
    .min(0, 'จำนวนเงินต้องไม่ติดลบ')
    .nullable()
    .optional(),
  items: z.array(entryItemInputSchema).max(100, 'รายการย่อยต้องไม่เกิน 100 รายการ').optional(),
});

const idSchema = z.string().trim().min(1, 'รหัสรายการไม่ถูกต้อง');

export type CreateEntryInput = z.input<typeof createEntrySchema>;

async function getCurrentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}

/** Create a checklist entry with optional sub-items owned by the authenticated user. */
export async function createEntry(
  input: CreateEntryInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsed = createEntrySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'ข้อมูลรายการไม่ถูกต้อง',
      };
    }

    const data = parsed.data;
    const normalizedCategoryId = data.categoryId?.trim() || null;

    if (normalizedCategoryId) {
      const category = await prisma.category.findFirst({
        where: { id: normalizedCategoryId, userId },
        select: { id: true },
      });
      if (!category) {
        return { ok: false, error: 'ไม่พบหมวดหมู่ที่เลือก' };
      }
    }

    const items = data.items ?? [];
    const entryAmount =
      items.length > 0
        ? summarizeEntryItems(
            items.map((item) => ({
              amount: item.amount,
              quantity: item.quantity ?? 1,
              isCompleted: false,
            }))
          ).totalAmount
        : (data.amount ?? null);

    const normalizedDescription = data.description?.trim() || null;
    const normalizedDueDate = data.dueDate?.trim()
      ? new Date(`${data.dueDate.trim()}T12:00:00.000Z`)
      : null;

    const entry = await prisma.entry.create({
      data: {
        userId,
        categoryId: normalizedCategoryId,
        title: data.title,
        description: normalizedDescription,
        dueDate: normalizedDueDate,
        priority: data.priority,
        amount: entryAmount,
        items:
          items.length > 0
            ? {
                create: items.map((item, idx) => ({
                  title: item.title,
                  amount: item.amount,
                  quantity: item.quantity ?? 1,
                  isCompleted: false,
                  sortOrder: idx,
                })),
              }
            : undefined,
      },
      select: { id: true },
    });

    revalidatePath('/entries');
    return { ok: true, data: { id: entry.id } };
  } catch (err) {
    console.error('[createEntry Error]:', err);
    return { ok: false, error: 'ไม่สามารถสร้างรายการได้ กรุณาลองใหม่' };
  }
}

/** Toggle an entry status between `completed` and `pending` for the owning user. */
export async function toggleEntryStatus(
  entryId: string
): Promise<ActionResult<{ status: 'pending' | 'completed' }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(entryId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการอัปเดต' };
    }

    const existing = await prisma.entry.findFirst({
      where: { id: parsedId.data, userId },
      select: { id: true, status: true },
    });
    if (!existing) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการอัปเดต' };
    }

    const nextStatus =
      existing.status === 'completed' ? 'pending' : 'completed';

    const updated = await prisma.entry.updateMany({
      where: { id: existing.id, userId },
      data: { status: nextStatus },
    });
    if (updated.count !== 1) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการอัปเดต' };
    }

    revalidatePath('/entries');
    return { ok: true, data: { status: nextStatus } };
  } catch (err) {
    console.error('[toggleEntryStatus Error]:', err);
    return { ok: false, error: 'ไม่สามารถเปลี่ยนสถานะรายการได้ กรุณาลองใหม่' };
  }
}

/** Toggle completion state of a single checklist sub-item owned by the authenticated user. */
export async function toggleEntryItem(
  itemId: string
): Promise<ActionResult<{ isCompleted: boolean }>> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(itemId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบรายการย่อยที่ต้องการอัปเดต' };
    }

    const item = await prisma.entryItem.findUnique({
      where: { id: parsedId.data },
      select: {
        id: true,
        isCompleted: true,
        entry: { select: { id: true, userId: true } },
      },
    });

    if (!item || item.entry.userId !== userId) {
      return { ok: false, error: 'ไม่พบรายการย่อยที่ต้องการอัปเดต' };
    }

    const updated = await prisma.entryItem.update({
      where: { id: item.id },
      data: { isCompleted: !item.isCompleted },
      select: { isCompleted: true },
    });

    revalidatePath('/entries');
    return { ok: true, data: { isCompleted: updated.isCompleted } };
  } catch (err) {
    console.error('[toggleEntryItem Error]:', err);
    return { ok: false, error: 'ไม่สามารถอัปเดตรายการย่อยได้ กรุณาลองใหม่' };
  }
}

/** Delete an entry (and cascade its sub-items) owned by the authenticated user. */
export async function deleteEntry(entryId: string): Promise<ActionResult> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return { ok: false, error: UNAUTHENTICATED_ERROR };
    }

    const parsedId = idSchema.safeParse(entryId);
    if (!parsedId.success) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการลบ' };
    }

    const result = await prisma.entry.deleteMany({
      where: { id: parsedId.data, userId },
    });

    if (result.count !== 1) {
      return { ok: false, error: 'ไม่พบรายการที่ต้องการลบ' };
    }

    revalidatePath('/entries');
    return { ok: true };
  } catch (err) {
    console.error('[deleteEntry Error]:', err);
    return { ok: false, error: 'ไม่สามารถลบรายการได้ กรุณาลองใหม่' };
  }
}

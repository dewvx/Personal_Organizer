import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { streamText, tool } from 'ai';
import { google } from '@ai-sdk/google';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { summarizeDormDebts } from '@/lib/dorm-debt';
import { toIsoDateString } from '@/lib/format';
import { prisma } from '@/lib/prisma';

const chatMessageSchema = z
  .object({
    role: z.enum(['user', 'assistant', 'data']),
    content: z.union([z.string(), z.array(z.any())]).optional(),
    parts: z.array(z.any()).optional(),
  })
  .passthrough()
  .refine(
    (msg) =>
      msg.content !== undefined ||
      (Array.isArray(msg.parts) && msg.parts.length > 0),
    { message: 'ข้อความต้องมีเนื้อหา' }
  );

const assistantRequestSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1, 'กรุณาส่งข้อความอย่างน้อย 1 รายการ')
    .refine(
      (msgs) => msgs.some((msg) => msg.role === 'user'),
      'กรุณาส่งข้อความจากผู้ใช้อย่างน้อย 1 รายการ'
    ),
});

const yearMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value: string): boolean {
  if (!isoDateRegex.test(value)) {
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

function resolveTransactionDate(rawDate: string | undefined): string {
  const trimmed = rawDate?.trim();
  if (trimmed && isValidIsoCalendarDate(trimmed)) {
    return trimmed;
  }
  return toIsoDateString(new Date());
}

function matchBestWallet<T extends { id: string; name: string }>(
  wallets: T[],
  walletName: string | undefined
): T | null {
  if (wallets.length === 0) {
    return null;
  }

  const needle = walletName?.trim().toLowerCase();
  if (!needle) {
    return wallets[0];
  }

  const exactMatch = wallets.find((w) => w.name.trim().toLowerCase() === needle);
  if (exactMatch) {
    return exactMatch;
  }

  const substringMatch = wallets.find((w) => {
    const hay = w.name.trim().toLowerCase();
    return hay.includes(needle) || needle.includes(hay);
  });

  return substringMatch ?? wallets[0];
}

function matchBestCategory<T extends { id: string; name: string; type: string }>(
  categories: T[],
  categoryName: string | undefined
): T | null {
  const needle = categoryName?.trim().toLowerCase();
  if (!needle || categories.length === 0) {
    return null;
  }

  const typePriority: Record<string, number> = {
    expense: 0,
    general: 1,
    income: 2,
  };

  const sorted = [...categories].sort(
    (a, b) => (typePriority[a.type] ?? 9) - (typePriority[b.type] ?? 9)
  );

  const exactMatch = sorted.find((c) => c.name.trim().toLowerCase() === needle);
  if (exactMatch) {
    return exactMatch;
  }

  const substringMatch = sorted.find((c) => {
    const hay = c.name.trim().toLowerCase();
    return hay.includes(needle) || needle.includes(hay);
  });

  return substringMatch ?? null;
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json(
        { error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' },
        { status: 401 }
      );
    }
    const userId = session.user.id;

    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      return NextResponse.json(
        {
          error:
            'ยังไม่ได้ตั้งค่า GOOGLE_GENERATIVE_AI_API_KEY ในไฟล์ .env กรุณาใส่ Gemini API Key ก่อนใช้งานผู้ช่วย AI',
        },
        { status: 500 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' },
        { status: 400 }
      );
    }

    const parsedBody = assistantRequestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ?? 'ข้อมูลคำขอไม่ถูกต้อง',
        },
        { status: 400 }
      );
    }

    const todayIso = toIsoDateString(new Date());

    const result = streamText({
      model: google('gemini-2.5-flash'),
      maxSteps: 4,
      system: `คุณคือผู้ช่วยการเงินส่วนตัว (AI Financial Assistant) สำหรับแอป Personal Organizer
วันที่ปัจจุบัน (UTC): ${todayIso}

กฎการตอบและใช้งานเครื่องมือ:
1. ตอบกลับเป็นภาษาไทยที่สุภาพ กระชับ ชัดเจน และอ่านง่าย
2. ต้องใช้ tools ที่ให้ไว้เพื่อดึงข้อมูลจริงหรือบันทึกรายการจริงของผู้ใช้เสมอ ห้ามคาดเดาหรือแต่งตัวเลขขึ้นมาเอง
3. เมื่อผู้ใช้ถามสรุปการเงินรายเดือน ให้เรียก getMonthlySummary
4. เมื่อผู้ใช้สั่งบันทึกรายจ่ายจากข้อความ (เช่น "ซื้อกาแฟ 65 บาท", "จ่ายค่าข้าว 120 บาทผ่าน K PLUS") ให้เรียก createExpenseFromText แล้วแจ้งยืนยันชื่อร้าน/รายการ จำนวนเงิน (บาท) กระเป๋าเงินที่ใช้ หมวดหมู่ และวันที่ให้ชัดเจน (หรือแจ้งสาเหตุชัดเจนหากบันทึกไม่สำเร็จ)
5. เมื่อผู้ใช้ถามเรื่องเพื่อนหอพักหรือยอดค้างชำระ ให้เรียก getDormDebtSummary แล้วสรุปยอดให้เข้าใจง่ายว่าใครต้องโอนคืนเรา หรือเราต้องโอนคืนใคร`,
      messages: parsedBody.data.messages as Parameters<
        typeof streamText
      >[0]['messages'],
      tools: {
        getMonthlySummary: tool({
          description:
            'ดึงสรุปรายรับ รายจ่าย ยอดสุทธิ และหมวดหมู่ที่ใช้จ่ายสูงสุดของเดือนที่ระบุ (หรือเดือนปัจจุบัน)',
          parameters: z.object({
            yearMonth: z
              .string()
              .regex(yearMonthRegex)
              .optional()
              .describe(
                'เดือนรูปแบบ YYYY-MM เช่น 2026-12 ถ้าไม่ระบุจะใช้เดือนปัจจุบัน'
              ),
          }),
          execute: async ({ yearMonth }) => {
            const now = new Date();
            let year = now.getUTCFullYear();
            let month = now.getUTCMonth() + 1;

            if (yearMonth && yearMonthRegex.test(yearMonth)) {
              const [y, m] = yearMonth.split('-').map(Number);
              year = y;
              month = m;
            }

            const targetYearMonth = `${year}-${String(month).padStart(2, '0')}`;
            const startOfMonth = new Date(Date.UTC(year, month - 1, 1));
            const startOfNextMonth = new Date(Date.UTC(year, month, 1));

            const transactions = await prisma.transaction.findMany({
              where: {
                userId,
                transactionDate: {
                  gte: startOfMonth,
                  lt: startOfNextMonth,
                },
                type: { in: ['income', 'expense'] },
              },
              select: {
                type: true,
                amount: true,
                category: { select: { id: true, name: true } },
              },
            });

            let incomeSatang = 0;
            let expenseSatang = 0;
            const categoryTotals = new Map<string, number>();

            for (const tx of transactions) {
              const satang = Math.round(Number(tx.amount) * 100);
              if (tx.type === 'income') {
                incomeSatang += satang;
              } else if (tx.type === 'expense') {
                expenseSatang += satang;
                const catName = tx.category?.name ?? 'ไม่ระบุหมวดหมู่';
                categoryTotals.set(
                  catName,
                  (categoryTotals.get(catName) ?? 0) + satang
                );
              }
            }

            const topSpendingCategories = Array.from(categoryTotals.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([categoryName, totalSatang]) => ({
                categoryName,
                amount: totalSatang / 100,
              }));

            return {
              yearMonth: targetYearMonth,
              transactionCount: transactions.length,
              incomeTotal: incomeSatang / 100,
              expenseTotal: expenseSatang / 100,
              netTotal: (incomeSatang - expenseSatang) / 100,
              topSpendingCategories,
            };
          },
        }),

        createExpenseFromText: tool({
          description:
            'บันทึกรายจ่ายใหม่ลงฐานข้อมูลและหักยอดเงินในกระเป๋าเงินของผู้ใช้โดยอัตโนมัติ',
          parameters: z.object({
            merchant: z
              .string()
              .trim()
              .min(1)
              .max(255)
              .describe('ชื่อร้านค้าหรือรายละเอียดรายจ่าย เช่น ซื้อกาแฟ, ข้าวมันไก่'),
            amount: z
              .number()
              .finite()
              .positive()
              .describe('จำนวนเงินรายจ่าย (บาท) ต้องมากกว่า 0'),
            categoryName: z
              .string()
              .trim()
              .max(80)
              .optional()
              .describe('ชื่อหมวดหมู่ที่ต้องการ (ถ้ามี) เช่น อาหารและเครื่องดื่ม, เดินทาง'),
            walletName: z
              .string()
              .trim()
              .max(80)
              .optional()
              .describe('ชื่อกระเป๋าเงินที่จ่าย (ถ้ามี) เช่น เงินสด, K PLUS'),
            transactionDate: z
              .string()
              .regex(isoDateRegex)
              .optional()
              .describe('วันที่ทำรายการรูปแบบ YYYY-MM-DD (ถ้าไม่ระบุจะใช้วันนี้)'),
          }),
          execute: async ({
            merchant,
            amount,
            categoryName,
            walletName,
            transactionDate,
          }) => {
            const normalizedAmount = Math.round(amount * 100) / 100;
            if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
              return {
                ok: false,
                error: 'จำนวนเงินต้องมากกว่า 0 บาท',
              };
            }

            const resolvedDate = resolveTransactionDate(transactionDate);
            const parsedDate = new Date(`${resolvedDate}T12:00:00.000Z`);

            const [wallets, categories] = await Promise.all([
              prisma.wallet.findMany({
                where: { userId, isArchived: false },
                orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                select: { id: true, name: true },
              }),
              prisma.category.findMany({
                where: { userId },
                orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
                select: { id: true, name: true, type: true },
              }),
            ]);

            const matchedWallet = matchBestWallet(wallets, walletName);
            if (!matchedWallet) {
              return {
                ok: false,
                error: 'ไม่พบกระเป๋าเงินที่ใช้งานได้ กรุณาสร้างกระเป๋าเงินก่อน',
              };
            }

            const matchedCategory = matchBestCategory(categories, categoryName);

            let createdTx: { id: string };
            try {
              createdTx = await prisma.$transaction(async (tx) => {
                const updated = await tx.wallet.updateMany({
                  where: {
                    id: matchedWallet.id,
                    userId,
                    isArchived: false,
                  },
                  data: { balance: { decrement: normalizedAmount } },
                });

                if (updated.count !== 1) {
                  throw new Error('WALLET_UPDATE_FAILED');
                }

                return tx.transaction.create({
                  data: {
                    userId,
                    walletId: matchedWallet.id,
                    categoryId: matchedCategory?.id ?? null,
                    type: 'expense',
                    amount: normalizedAmount,
                    merchant: merchant.trim(),
                    source: 'manual',
                    transactionDate: parsedDate,
                  },
                  select: { id: true },
                });
              });
            } catch (err) {
              console.error('[AI Assistant createExpenseFromText Error]:', err);
              return {
                ok: false,
                error: 'ไม่สามารถบันทึกค่าใช้จ่ายลงกระเป๋าเงินได้ กรุณาลองใหม่อีกครั้ง',
              };
            }

            revalidatePath('/dashboard');
            revalidatePath('/finance');
            revalidatePath('/dorm');

            return {
              ok: true,
              transactionId: createdTx.id,
              merchant: merchant.trim(),
              amount: normalizedAmount,
              walletName: matchedWallet.name,
              categoryName: matchedCategory?.name ?? null,
              transactionDate: resolvedDate,
            };
          },
        }),

        getDormDebtSummary: tool({
          description:
            'สรุปยอดค้างชำระบิลหอพักทั้งหมดว่าเพื่อนคนไหนค้างเงินเรา หรือเราค้างเงินเพื่อนคนไหน',
          parameters: z.object({}),
          execute: async () => {
            const unsettledBills = await prisma.dormBill.findMany({
              where: {
                userId,
                shares: { some: { isSettled: false } },
              },
              select: {
                id: true,
                title: true,
                paidByMe: true,
                shares: {
                  where: { isSettled: false },
                  select: {
                    friendId: true,
                    amount: true,
                    isSettled: true,
                    friend: {
                      select: {
                        id: true,
                        name: true,
                        promptpayNumber: true,
                      },
                    },
                  },
                },
              },
            });

            return summarizeDormDebts(
              unsettledBills.map((bill) => ({
                id: bill.id,
                title: bill.title,
                paidByMe: bill.paidByMe,
                shares: bill.shares.map((share) => ({
                  friendId: share.friendId,
                  amount: Number(share.amount),
                  isSettled: share.isSettled,
                  friend: share.friend,
                })),
              }))
            );
          },
        }),
      },
    });

    return result.toDataStreamResponse({
      getErrorMessage: (err) => {
        console.error('[AI Assistant Stream Error]:', err);
        return 'เกิดข้อผิดพลาดในการประมวลผลผู้ช่วย AI';
      },
    });
  } catch (err) {
    console.error('[AI Assistant Route Error]:', err);
    return NextResponse.json(
      { error: 'ไม่สามารถเชื่อมต่อผู้ช่วย AI ได้ กรุณาลองใหม่อีกครั้ง' },
      { status: 500 }
    );
  }
}

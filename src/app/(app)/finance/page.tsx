import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { toIsoDateString } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import {
  FinanceClient,
  type FinanceCategory,
  type FinanceMonthlyBudget,
  type FinanceTransaction,
  type FinanceWallet,
} from '@/components/finance/FinanceClient';

export const dynamic = 'force-dynamic';

export default async function FinancePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const startOfMonth = new Date(Date.UTC(year, month, 1));
  const startOfNextMonth = new Date(Date.UTC(year, month + 1, 1));
  const currentYearMonth = `${year}-${String(month + 1).padStart(2, '0')}`;
  const todayIso = toIsoDateString(now);

  const [wallets, categories, monthlyBudgets, monthExpenses, recentTransactions] =
    await Promise.all([
      prisma.wallet.findMany({
        where: { userId, isArchived: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          type: true,
          balance: true,
          color: true,
        },
      }),
      prisma.category.findMany({
        where: { userId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          type: true,
          color: true,
          monthlyBudget: true,
        },
      }),
      prisma.monthlyBudget.findMany({
        where: { userId, yearMonth: currentYearMonth },
        select: {
          id: true,
          categoryId: true,
          yearMonth: true,
          budgetAmount: true,
        },
      }),
      prisma.transaction.findMany({
        where: {
          userId,
          type: 'expense',
          transactionDate: { gte: startOfMonth, lt: startOfNextMonth },
        },
        select: {
          categoryId: true,
          amount: true,
        },
      }),
      prisma.transaction.findMany({
        where: { userId },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        take: 50,
        select: {
          id: true,
          type: true,
          amount: true,
          merchant: true,
          note: true,
          source: true,
          referenceCode: true,
          transactionDate: true,
          wallet: { select: { id: true, name: true } },
          toWallet: { select: { id: true, name: true } },
          category: { select: { id: true, name: true, color: true } },
        },
      }),
    ]);

  const spentSatangByCategory: Record<string, number> = {};
  let totalMonthlyExpenseSatang = 0;
  for (const row of monthExpenses) {
    const satang = Math.round(Number(row.amount) * 100);
    totalMonthlyExpenseSatang += satang;
    if (row.categoryId) {
      spentSatangByCategory[row.categoryId] =
        (spentSatangByCategory[row.categoryId] ?? 0) + satang;
    }
  }
  const totalMonthlyExpense = totalMonthlyExpenseSatang / 100;
  const spentByCategory: Record<string, number> = {};
  for (const [categoryId, satang] of Object.entries(spentSatangByCategory)) {
    spentByCategory[categoryId] = satang / 100;
  }

  const serializedWallets: FinanceWallet[] = wallets.map((w) => ({
    id: w.id,
    name: w.name,
    type: w.type,
    balance: Number(w.balance),
    color: w.color,
  }));

  const serializedCategories: FinanceCategory[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    type: c.type,
    color: c.color,
    monthlyBudget: c.monthlyBudget !== null ? Number(c.monthlyBudget) : null,
  }));

  const serializedBudgets: FinanceMonthlyBudget[] = monthlyBudgets.map((b) => ({
    id: b.id,
    categoryId: b.categoryId,
    yearMonth: b.yearMonth,
    budgetAmount: Number(b.budgetAmount),
  }));

  const serializedTransactions: FinanceTransaction[] = recentTransactions.map(
    (tx) => ({
      id: tx.id,
      type: tx.type,
      amount: Number(tx.amount),
      merchant: tx.merchant,
      note: tx.note,
      source: tx.source,
      referenceCode: tx.referenceCode,
      transactionDate: toIsoDateString(tx.transactionDate),
      wallet: tx.wallet,
      toWallet: tx.toWallet,
      category: tx.category,
    })
  );

  return (
    <FinanceClient
      wallets={serializedWallets}
      categories={serializedCategories}
      monthlyBudgets={serializedBudgets}
      spentByCategory={spentByCategory}
      totalMonthlyExpense={totalMonthlyExpense}
      transactions={serializedTransactions}
      currentYearMonth={currentYearMonth}
      todayIso={todayIso}
    />
  );
}

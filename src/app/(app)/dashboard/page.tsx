import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ScanLine,
  Wallet as WalletIcon,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Receipt,
  Building2,
} from 'lucide-react';
import { auth } from '@/lib/auth';
import { summarizeDormDebts } from '@/lib/dorm-debt';
import { calculateDailyDormBudget } from '@/lib/finance-math';
import { formatBaht } from '@/lib/format';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [userRecord, wallets, monthTransactions, recentTransactions] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { dormModeEnabled: true },
      }),
      prisma.wallet.findMany({
        where: { userId, isArchived: false },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.transaction.findMany({
        where: {
          userId,
          transactionDate: { gte: startOfMonth },
          type: { in: ['income', 'expense'] },
        },
        select: { type: true, amount: true },
      }),
      prisma.transaction.findMany({
        where: { userId },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        take: 10,
        include: {
          category: { select: { name: true, color: true } },
          wallet: { select: { name: true } },
          toWallet: { select: { name: true } },
        },
      }),
    ]);

  const totalBalance = wallets.reduce((sum, w) => sum + Number(w.balance), 0);

  const dormModeEnabled = userRecord?.dormModeEnabled ?? false;
  let dormCardsData: {
    dailyBudget: ReturnType<typeof calculateDailyDormBudget>;
    debtSummary: ReturnType<typeof summarizeDormDebts>;
  } | null = null;

  if (dormModeEnabled) {
    const startOfUtcDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const startOfNextUtcDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    );

    const [todayExpenses, unsettledBills] = await Promise.all([
      prisma.transaction.aggregate({
        where: {
          userId,
          type: 'expense',
          transactionDate: { gte: startOfUtcDay, lt: startOfNextUtcDay },
        },
        _sum: { amount: true },
      }),
      prisma.dormBill.findMany({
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
                select: { id: true, name: true, promptpayNumber: true },
              },
            },
          },
        },
      }),
    ]);

    const spentToday = Number(todayExpenses._sum.amount ?? 0);
    const dailyBudget = calculateDailyDormBudget({
      availableBalance: totalBalance,
      spentToday,
      today: now,
    });
    const debtSummary = summarizeDormDebts(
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

    dormCardsData = { dailyBudget, debtSummary };
  }

  let monthlyIncomeSatang = 0;
  let monthlyExpenseSatang = 0;
  for (const tx of monthTransactions) {
    const satang = Math.round(Number(tx.amount) * 100);
    if (tx.type === 'income') monthlyIncomeSatang += satang;
    if (tx.type === 'expense') monthlyExpenseSatang += satang;
  }
  const monthlyIncome = monthlyIncomeSatang / 100;
  const monthlyExpense = monthlyExpenseSatang / 100;
  const monthlyNet = (monthlyIncomeSatang - monthlyExpenseSatang) / 100;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Top Banner & Quick CTA */}
      <div className="flex flex-col gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Gemini Vision + Auto-Categorization</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">
            สวัสดี, {session.user.name || 'ผู้ใช้งาน'}
          </h1>
          <p className="mt-1 text-sm text-indigo-100">
            อัปโหลดสลิปโอนเงินหรือใบเสร็จ ให้ AI อ่านยอดและเลือกหมวดหมู่ให้อัตโนมัติในไม่กี่วินาที
          </p>
        </div>

        <Link
          href="/scan"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50"
        >
          <ScanLine className="h-4 w-4" />
          <span>สแกนสลิป / ใบเสร็จเลย</span>
        </Link>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>ยอดเงินรวมทุกกระเป๋า</span>
            <WalletIcon className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{formatBaht(totalBalance)}</p>
          <p className="mt-1 text-xs text-slate-500">ทั้งหมด {wallets.length} กระเป๋าเงิน</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>รายรับเดือนนี้</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatBaht(monthlyIncome)}
          </p>
          <p className="mt-1 text-xs text-slate-500">ตั้งแต่ต้นเดือนปัจจุบัน</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>รายจ่ายเดือนนี้</span>
            <ArrowDownRight className="h-4 w-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-600">
            {formatBaht(monthlyExpense)}
          </p>
          <p className="mt-1 text-xs text-slate-500">ตั้งแต่ต้นเดือนปัจจุบัน</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>เงินคงเหลือสุทธิเดือนนี้</span>
            <Sparkles className="h-4 w-4 text-violet-600" />
          </div>
          <p
            className={`mt-2 text-2xl font-bold ${
              monthlyNet >= 0 ? 'text-slate-900' : 'text-rose-600'
            }`}
          >
            {formatBaht(monthlyNet)}
          </p>
          <p className="mt-1 text-xs text-slate-500">รายรับ - รายจ่ายเดือนนี้</p>
        </div>
      </div>

      {/* Dorm Mode Summary Cards */}
      {dormCardsData && (
        <section className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/dorm"
            className="group rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm transition hover:border-indigo-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-indigo-600" />
                <span>วันนี้ใช้ได้อีก</span>
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  dormCardsData.dailyBudget.status === 'over'
                    ? 'bg-rose-100 text-rose-700'
                    : dormCardsData.dailyBudget.status === 'warning'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {dormCardsData.dailyBudget.status === 'over'
                  ? 'เกินงบ'
                  : dormCardsData.dailyBudget.status === 'warning'
                    ? 'ใกล้เต็มงบ'
                    : 'ปกติ'}
              </span>
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                dormCardsData.dailyBudget.remainingToday < 0
                  ? 'text-rose-600'
                  : 'text-slate-900'
              }`}
            >
              {formatBaht(dormCardsData.dailyBudget.remainingToday)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              โควตา {formatBaht(dormCardsData.dailyBudget.dailyQuota)}/วัน • เหลือ{' '}
              {dormCardsData.dailyBudget.remainingDaysInMonth} วันในเดือนนี้
            </p>
          </Link>

          <Link
            href="/dorm"
            className="group rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm transition hover:border-indigo-300"
          >
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>ค้างรับ / ค้างจ่ายหอพัก</span>
              <span className="text-indigo-600 group-hover:underline">จัดการบิล →</span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4">
              <div>
                <p className="text-[11px] text-slate-400">เพื่อนต้องคืนเรา</p>
                <p className="text-xl font-bold text-emerald-600">
                  {formatBaht(dormCardsData.debtSummary.owedToMeTotal)}
                </p>
              </div>
              <div className="h-8 w-px bg-slate-200" />
              <div>
                <p className="text-[11px] text-slate-400">เราต้องคืนเพื่อน</p>
                <p className="text-xl font-bold text-rose-600">
                  {formatBaht(dormCardsData.debtSummary.iOweTotal)}
                </p>
              </div>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {dormCardsData.debtSummary.byFriend.length > 0
                ? `มีรายการค้างกับเพื่อน ${dormCardsData.debtSummary.byFriend.length} คน`
                : 'ไม่มียอดค้างชำระในขณะนี้'}
            </p>
          </Link>
        </section>
      )}

      {/* Wallets List */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">กระเป๋าเงินของคุณ</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {wallets.map((wallet) => (
            <div
              key={wallet.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">{wallet.name}</span>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: wallet.color }}
                />
              </div>
              <p className="mt-2 text-xl font-bold text-slate-900">
                {formatBaht(Number(wallet.balance))}
              </p>
              <p className="mt-0.5 text-xs uppercase text-slate-400">{wallet.type}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Transactions */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">รายการล่าสุด</h2>
          </div>
          <Link
            href="/scan"
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            + สแกนเพิ่ม
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-600">
              ยังไม่มีรายการธุรกรรมในระบบ
            </p>
            <p className="mt-1 text-xs text-slate-400">
              ลองกดปุ่ม &ldquo;สแกนสลิป / ใบเสร็จเลย&rdquo; เพื่อทดสอบบันทึกด้วย Gemini AI
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((tx) => {
              const amount = Number(tx.amount);
              const isExpense = tx.type === 'expense';
              const isTransfer = tx.type === 'transfer';
              const title =
                tx.merchant ||
                tx.note ||
                (isTransfer ? 'โอนเงินระหว่างกระเป๋า' : 'รายการไม่ระบุชื่อ');
              const amountPrefix = isExpense ? '-' : isTransfer ? '' : '+';
              const amountColor = isExpense
                ? 'text-rose-600'
                : isTransfer
                  ? 'text-indigo-600'
                  : 'text-emerald-600';

              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {title}
                      </p>
                      {tx.source === 'ai_slip' && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          AI Slip
                        </span>
                      )}
                      {tx.source === 'dorm_settle' && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          หอพัก
                        </span>
                      )}
                      {isTransfer && (
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          โอนเงิน
                        </span>
                      )}
                      {tx.category && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: tx.category.color }}
                        >
                          {tx.category.name}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {tx.transactionDate.toISOString().slice(0, 10)} • {tx.wallet.name}
                      {isTransfer ? ` → ${tx.toWallet?.name ?? 'กระเป๋าปลายทาง'}` : ''}
                      {tx.referenceCode ? ` • Ref: ${tx.referenceCode}` : ''}
                    </p>
                  </div>

                  <p className={`shrink-0 text-sm font-bold ${amountColor}`}>
                    {amountPrefix}
                    {formatBaht(amount)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

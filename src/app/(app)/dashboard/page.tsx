import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Building2,
  ChevronRight,
  Receipt,
  ScanLine,
  Sparkles,
  Wallet as WalletIcon,
} from 'lucide-react';
import { auth } from '@/lib/auth';
import { summarizeDormDebts } from '@/lib/dorm-debt';
import { calculateDailyDormBudget } from '@/lib/finance-math';
import { formatBaht } from '@/lib/format';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

function getBangkokGreeting(now: Date): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hour12: false,
    timeZone: 'Asia/Bangkok',
  }).format(now);
  const hour = Number(hourStr);
  if (hour >= 5 && hour < 12) return 'สวัสดีตอนเช้า';
  if (hour >= 12 && hour < 17) return 'สวัสดีตอนบ่าย';
  if (hour >= 17 && hour < 21) return 'สวัสดีตอนเย็น';
  return 'สวัสดีตอนดึก';
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const now = new Date();
  const greeting = getBangkokGreeting(now);
  const displayName = session.user.name || 'ผู้ใช้งาน';
  const avatarInitial = Array.from(displayName.trim() || 'U')[0]?.toUpperCase() ?? 'U';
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

  // Progress bar metrics inside the hero card
  let progressLabel = 'สัดส่วนรายจ่ายต่อรายรับเดือนนี้';
  let progressPercent = 0;
  if (dormCardsData && dormCardsData.dailyBudget.dailyQuota > 0) {
    const usedToday = Math.max(
      0,
      dormCardsData.dailyBudget.dailyQuota - dormCardsData.dailyBudget.remainingToday
    );
    progressPercent = Math.min(
      100,
      Math.round((usedToday / dormCardsData.dailyBudget.dailyQuota) * 100)
    );
    progressLabel = `ใช้งบวันนี้ไปแล้ว • เหลือ ${formatBaht(dormCardsData.dailyBudget.remainingToday)}`;
  } else if (monthlyIncome > 0) {
    progressPercent = Math.min(100, Math.round((monthlyExpense / monthlyIncome) * 100));
  } else if (monthlyExpense > 0) {
    progressPercent = 100;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 md:space-y-6">
      {/* Greeting Row */}
      <section className="flex items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <p className="text-xs font-normal text-[#7D84A3]">{greeting}</p>
          <h1 className="mt-0.5 truncate text-xl font-semibold tracking-tight text-[#1D213A] sm:text-2xl">
            สวัสดี, {displayName}
          </h1>
          <p className="mt-0.5 text-xs font-normal text-[#7D84A3] sm:text-sm">
            สรุปการเงินและรายการของคุณวันนี้
          </p>
        </div>

        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-4 border-white bg-gradient-to-br from-[#7B84FF] via-[#9E88FF] to-[#C8A8FF] text-lg font-semibold text-white shadow-[0_10px_24px_rgba(123,110,246,0.28)] sm:h-14 sm:w-14 sm:text-xl">
          <span>{avatarInitial}</span>
        </div>
      </section>

      {/* Responsive KPI Stat Cards (2-col + full-width Net on mobile, 3-col on sm+) */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="glass-card min-w-0 p-3.5 sm:p-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EEE9FF] text-[#7B5CFA] sm:h-9 sm:w-9">
            <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <p className="mt-2.5 whitespace-nowrap text-base font-semibold tabular-nums text-[#1D213A] sm:text-xl">
            {formatBaht(monthlyIncome)}
          </p>
          <p className="mt-0.5 text-[11px] font-normal text-[#7D84A3] sm:text-xs">
            รายรับเดือนนี้
          </p>
        </div>

        <div className="glass-card min-w-0 p-3.5 sm:p-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FFEBE6] text-[#F16C57] sm:h-9 sm:w-9">
            <ArrowDownRight className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <p className="mt-2.5 whitespace-nowrap text-base font-semibold tabular-nums text-[#1D213A] sm:text-xl">
            {formatBaht(monthlyExpense)}
          </p>
          <p className="mt-0.5 text-[11px] font-normal text-[#7D84A3] sm:text-xs">
            รายจ่ายเดือนนี้
          </p>
        </div>

        <div className="glass-card col-span-2 flex min-w-0 items-center justify-between gap-3 p-3.5 sm:col-span-1 sm:block sm:p-4">
          <div className="flex items-center gap-2.5 sm:block">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E5EEFF] text-[#4C78FF] sm:h-9 sm:w-9">
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <p className="text-xs font-normal text-[#7D84A3] sm:hidden">
              สุทธิเดือนนี้
            </p>
          </div>
          <div className="min-w-0 text-right sm:text-left">
            <p
              className={`whitespace-nowrap text-base font-semibold tabular-nums sm:mt-2.5 sm:text-xl ${
                monthlyNet >= 0 ? 'text-[#1D213A]' : 'text-rose-600'
              }`}
            >
              {formatBaht(monthlyNet)}
            </p>
            <p className="mt-0.5 hidden text-xs font-normal text-[#7D84A3] sm:block">
              สุทธิเดือนนี้
            </p>
          </div>
        </div>
      </section>

      {/* Featured Hero Gradient Card */}
      <section className="hero-gradient relative overflow-hidden rounded-[28px] p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/20 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-[#CBB2FF]/35 blur-2xl"
        />

        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
              <WalletIcon className="h-3.5 w-3.5 shrink-0" />
              <span>ยอดเงินรวมทุกกระเป๋า • {wallets.length} กระเป๋า</span>
            </div>
            <p className="mt-3 break-words text-[26px] font-semibold leading-tight tracking-tight tabular-nums sm:text-4xl">
              {formatBaht(totalBalance)}
            </p>
            <Link
              href="/scan"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/30 active:scale-95"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>สแกนสลิป AI</span>
            </Link>
          </div>

          <Link
            href="/scan"
            aria-label="ไปหน้าสแกนสลิป AI"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#636BFF] shadow-lg transition hover:scale-105 active:scale-95 sm:h-11 sm:w-11"
          >
            <ChevronRight className="h-5 w-5" />
          </Link>
        </div>

        <div className="relative mt-5">
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-[11px] font-normal text-white/90">
            <span className="min-w-0">{progressLabel}</span>
            <span className="shrink-0 font-medium tabular-nums">{progressPercent}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Dorm Mode Summary Cards */}
      {dormCardsData && (
        <section className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <Link
            href="/dorm"
            className="glass-card group min-w-0 p-4 transition hover:shadow-[0_12px_32px_rgba(99,107,255,0.14)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-normal text-[#7D84A3]">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Building2 className="h-4 w-4 shrink-0 text-[#656CF6]" />
                <span>วันนี้ใช้ได้อีก</span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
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
              className={`mt-2 whitespace-nowrap text-xl font-semibold tabular-nums sm:text-2xl ${
                dormCardsData.dailyBudget.remainingToday < 0
                  ? 'text-rose-600'
                  : 'text-[#1D213A]'
              }`}
            >
              {formatBaht(dormCardsData.dailyBudget.remainingToday)}
            </p>
            <p className="mt-1 text-xs font-normal text-[#7D84A3]">
              โควตา {formatBaht(dormCardsData.dailyBudget.dailyQuota)}/วัน • เหลือ{' '}
              {dormCardsData.dailyBudget.remainingDaysInMonth} วันในเดือนนี้
            </p>
          </Link>

          <Link
            href="/dorm"
            className="glass-card group min-w-0 p-4 transition hover:shadow-[0_12px_32px_rgba(99,107,255,0.14)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-normal text-[#7D84A3]">
              <span>ค้างรับ / ค้างจ่ายหอพัก</span>
              <span className="shrink-0 font-medium text-[#656CF6] group-hover:underline">
                จัดการบิล →
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-normal text-[#949AB8]">เพื่อนต้องคืนเรา</p>
                <p className="whitespace-nowrap text-lg font-semibold tabular-nums text-emerald-600 sm:text-xl">
                  {formatBaht(dormCardsData.debtSummary.owedToMeTotal)}
                </p>
              </div>
              <div className="h-8 w-px bg-[#E5E8FA]" />
              <div className="min-w-0">
                <p className="text-[11px] font-normal text-[#949AB8]">เราต้องคืนเพื่อน</p>
                <p className="whitespace-nowrap text-lg font-semibold tabular-nums text-rose-500 sm:text-xl">
                  {formatBaht(dormCardsData.debtSummary.iOweTotal)}
                </p>
              </div>
            </div>
            <p className="mt-1 text-xs font-normal text-[#7D84A3]">
              {dormCardsData.debtSummary.byFriend.length > 0
                ? `มีรายการค้างกับเพื่อน ${dormCardsData.debtSummary.byFriend.length} คน`
                : 'ไม่มียอดค้างชำระในขณะนี้'}
            </p>
          </Link>
        </section>
      )}

      {/* Wallets Horizontal Strip (mobile) / Grid (desktop) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base font-semibold text-[#1D213A]">กระเป๋าเงินของคุณ</h2>
          <Link
            href="/finance"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[#656CF6] hover:underline"
          >
            <span>จัดการ</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0">
          {wallets.map((wallet) => (
            <div
              key={wallet.id}
              className="glass-row min-w-[185px] shrink-0 snap-start p-4 sm:min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-[#1D213A]">
                  {wallet.name}
                </span>
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-[#F4F5FF]"
                  style={{ backgroundColor: wallet.color }}
                />
              </div>
              <p className="mt-2 whitespace-nowrap text-base font-semibold tabular-nums text-[#1D213A] sm:text-lg">
                {formatBaht(Number(wallet.balance))}
              </p>
              <p className="mt-0.5 text-[11px] font-normal uppercase tracking-wide text-[#949AB8]">
                {wallet.type}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Transactions (My Tasks Card List Style) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base font-semibold text-[#1D213A]">รายการล่าสุด</h2>
          <Link
            href="/finance"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-[#656CF6] hover:underline"
          >
            <span>ดูทั้งหมด</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="glass-card px-6 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF0FF] text-[#656CF6]">
              <Receipt className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#1D213A]">
              ยังไม่มีรายการธุรกรรมในระบบ
            </p>
            <p className="mt-1 text-xs font-normal text-[#7D84A3]">
              ลองกดปุ่ม &ldquo;สแกนสลิป AI&rdquo; เพื่อบันทึกด้วย Gemini AI
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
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
                ? 'text-rose-500'
                : isTransfer
                  ? 'text-[#5B63F6]'
                  : 'text-emerald-600';
              const badgeStyle = isExpense
                ? 'bg-[#FFEBE8] text-[#EE6252]'
                : isTransfer
                  ? 'bg-[#EEF0FF] text-[#5B63F6]'
                  : 'bg-[#E6F8F0] text-emerald-600';

              return (
                <div
                  key={tx.id}
                  className="glass-row flex items-center justify-between gap-3 p-3.5 sm:p-4"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${badgeStyle}`}
                    >
                      {isExpense ? (
                        <ArrowDownRight className="h-4 w-4" />
                      ) : isTransfer ? (
                        <ArrowRightLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-medium text-[#1D213A]">
                          {title}
                        </p>
                        {tx.source === 'ai_slip' && (
                          <span className="shrink-0 rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-medium text-[#5B63F6]">
                            AI Slip
                          </span>
                        )}
                        {tx.source === 'dorm_settle' && (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                            หอพัก
                          </span>
                        )}
                        {tx.category && (
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium text-white"
                            style={{ backgroundColor: tx.category.color }}
                          >
                            {tx.category.name}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] font-normal text-[#7D84A3]">
                        {tx.transactionDate.toISOString().slice(0, 10)} • {tx.wallet.name}
                        {isTransfer ? ` → ${tx.toWallet?.name ?? 'กระเป๋าปลายทาง'}` : ''}
                      </p>
                    </div>
                  </div>

                  <p className={`shrink-0 whitespace-nowrap text-sm font-medium tabular-nums ${amountColor}`}>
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

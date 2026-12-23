import { redirect } from 'next/navigation';
import {
  DormClient,
  type DormBillItem,
  type DormFriendItem,
  type DormWalletOption,
} from '@/components/dorm/DormClient';
import { auth } from '@/lib/auth';
import { summarizeDormDebts } from '@/lib/dorm-debt';
import { calculateDailyDormBudget } from '@/lib/finance-math';
import { toIsoDateString } from '@/lib/format';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export default async function DormPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;
  const today = new Date();
  const startOfUtcDay = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  );
  const startOfNextUtcDay = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1)
  );

  const [userRecord, wallets, friends, bills, todayExpenseAggregate] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { dormModeEnabled: true },
      }),
      prisma.wallet.findMany({
        where: { userId, isArchived: false },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          balance: true,
          color: true,
        },
      }),
      prisma.dormFriend.findMany({
        where: { userId, isArchived: false },
        orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          nickname: true,
          phone: true,
          promptpayNumber: true,
          note: true,
        },
      }),
      prisma.dormBill.findMany({
        where: { userId },
        orderBy: [{ billDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          payerFriend: { select: { id: true, name: true } },
          wallet: { select: { id: true, name: true } },
          shares: {
            orderBy: { createdAt: 'asc' },
            include: {
              friend: {
                select: { id: true, name: true, promptpayNumber: true },
              },
              settledWallet: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.transaction.aggregate({
        where: {
          userId,
          type: 'expense',
          transactionDate: { gte: startOfUtcDay, lt: startOfNextUtcDay },
        },
        _sum: { amount: true },
      }),
    ]);

  const serializedWallets: DormWalletOption[] = wallets.map((w) => ({
    id: w.id,
    name: w.name,
    balance: Number(w.balance),
    color: w.color,
  }));

  const serializedFriends: DormFriendItem[] = friends.map((f) => ({
    id: f.id,
    name: f.name,
    nickname: f.nickname,
    phone: f.phone,
    promptpayNumber: f.promptpayNumber,
    note: f.note,
  }));

  const serializedBills: DormBillItem[] = bills.map((bill) => ({
    id: bill.id,
    title: bill.title,
    totalAmount: Number(bill.totalAmount),
    paidByMe: bill.paidByMe,
    payerFriendId: bill.payerFriendId,
    payerFriend: bill.payerFriend
      ? { id: bill.payerFriend.id, name: bill.payerFriend.name }
      : null,
    walletId: bill.walletId,
    wallet: bill.wallet ? { id: bill.wallet.id, name: bill.wallet.name } : null,
    billDate: toIsoDateString(bill.billDate),
    splitType: bill.splitType,
    note: bill.note,
    shares: bill.shares.map((share) => ({
      id: share.id,
      friendId: share.friendId,
      amount: Number(share.amount),
      isSettled: share.isSettled,
      settledAt: share.settledAt ? share.settledAt.toISOString() : null,
      settledWalletId: share.settledWalletId,
      settledWallet: share.settledWallet
        ? { id: share.settledWallet.id, name: share.settledWallet.name }
        : null,
      friend: {
        id: share.friend.id,
        name: share.friend.name,
        promptpayNumber: share.friend.promptpayNumber,
      },
    })),
  }));

  const availableBalance = serializedWallets.reduce((sum, w) => sum + w.balance, 0);
  const spentToday = Number(todayExpenseAggregate._sum.amount ?? 0);
  const dailyBudget = calculateDailyDormBudget({
    availableBalance,
    spentToday,
    today,
  });
  const debtSummary = summarizeDormDebts(serializedBills);

  return (
    <DormClient
      dormModeEnabled={userRecord?.dormModeEnabled ?? false}
      todayIso={toIsoDateString(today)}
      availableBalance={availableBalance}
      spentToday={spentToday}
      dailyBudget={dailyBudget}
      debtSummary={debtSummary}
      wallets={serializedWallets}
      friends={serializedFriends}
      bills={serializedBills}
    />
  );
}

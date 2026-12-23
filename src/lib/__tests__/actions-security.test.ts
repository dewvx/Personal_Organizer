import { beforeEach, describe, expect, it, mock } from 'bun:test';

interface MockWalletRow {
  id: string;
  userId: string;
  balance: number;
  isArchived: boolean;
}

interface MockCategoryRow {
  id: string;
  userId: string;
}

interface MockTransactionRow {
  id: string;
  userId: string;
  walletId: string;
  toWalletId: string | null;
  categoryId: string | null;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  merchant: string | null;
  note: string | null;
  source: 'manual' | 'ai_slip' | 'dorm_settle';
  transactionDate: Date;
}

interface MockDormBillRow {
  id: string;
  userId: string;
  title: string;
  paidByMe: boolean;
}

interface MockDormBillShareRow {
  id: string;
  billId: string;
  friendId: string;
  friendName: string;
  amount: number;
  isSettled: boolean;
  settledAt: Date | null;
  settledWalletId: string | null;
}

interface MockState {
  wallets: MockWalletRow[];
  categories: MockCategoryRow[];
  transactions: MockTransactionRow[];
  dormBills: MockDormBillRow[];
  dormShares: MockDormBillShareRow[];
}

let currentSessionUserId: string | null = 'user_a';
let transactionCallCount = 0;
let failSourceReversalWalletId: string | null = null;
let idSeq = 1;
let state: MockState = emptyState();

function emptyState(): MockState {
  return {
    wallets: [],
    categories: [],
    transactions: [],
    dormBills: [],
    dormShares: [],
  };
}

function cloneState(s: MockState): MockState {
  return {
    wallets: s.wallets.map((w) => ({ ...w })),
    categories: s.categories.map((c) => ({ ...c })),
    transactions: s.transactions.map((t) => ({
      ...t,
      transactionDate: new Date(t.transactionDate.getTime()),
    })),
    dormBills: s.dormBills.map((b) => ({ ...b })),
    dormShares: s.dormShares.map((sh) => ({
      ...sh,
      settledAt: sh.settledAt ? new Date(sh.settledAt.getTime()) : null,
    })),
  };
}

function applyBalanceDelta(
  currentBalance: number,
  change: { increment?: number; decrement?: number } | undefined
): number {
  if (!change) return currentBalance;
  if (change.increment !== undefined) return currentBalance + change.increment;
  if (change.decrement !== undefined) return currentBalance - change.decrement;
  return currentBalance;
}

const mockTx = {
  wallet: {
    async findFirst(args: {
      where: { id: string; userId: string; isArchived?: boolean };
    }) {
      const found = state.wallets.find(
        (w) =>
          w.id === args.where.id &&
          w.userId === args.where.userId &&
          (args.where.isArchived === undefined ||
            w.isArchived === args.where.isArchived)
      );
      return found ? { id: found.id } : null;
    },
    async deleteMany(args: { where: { billId: string; isSettled: boolean } }) {
      const before = state.dormShares.length;
      state.dormShares = state.dormShares.filter(
        (sh) =>
          !(
            sh.billId === args.where.billId &&
            sh.isSettled === args.where.isSettled
          )
      );
      return { count: before - state.dormShares.length };
    },
    async count(args: { where: { billId: string; isSettled: boolean } }) {
      return state.dormShares.filter(
        (sh) =>
          sh.billId === args.where.billId &&
          sh.isSettled === args.where.isSettled
      ).length;
    },
    async updateMany(args: {
      where: { id: string; userId: string; isArchived?: boolean };
      data: { balance?: { increment?: number; decrement?: number }; isArchived?: boolean };
    }) {
      if (
        failSourceReversalWalletId !== null &&
        args.where.id === failSourceReversalWalletId
      ) {
        return { count: 0 };
      }

      let count = 0;
      for (const wallet of state.wallets) {
        if (wallet.id !== args.where.id || wallet.userId !== args.where.userId) {
          continue;
        }
        if (
          args.where.isArchived !== undefined &&
          wallet.isArchived !== args.where.isArchived
        ) {
          continue;
        }
        count += 1;
        wallet.balance = applyBalanceDelta(wallet.balance, args.data.balance);
        if (args.data.isArchived !== undefined) {
          wallet.isArchived = args.data.isArchived;
        }
      }
      return { count };
    },
  },

  category: {
    async findFirst(args: { where: { id: string; userId: string } }) {
      const found = state.categories.find(
        (c) => c.id === args.where.id && c.userId === args.where.userId
      );
      return found ? { id: found.id } : null;
    },
  },

  transaction: {
    async findFirst(args: { where: { id: string; userId: string } }) {
      const found = state.transactions.find(
        (t) => t.id === args.where.id && t.userId === args.where.userId
      );
      return found ? { ...found } : null;
    },
    async create(args: {
      data: Omit<MockTransactionRow, 'id' | 'toWalletId' | 'categoryId' | 'merchant' | 'note'> & {
        toWalletId?: string | null;
        categoryId?: string | null;
        merchant?: string | null;
        note?: string | null;
      };
    }) {
      const id = `tx_${idSeq++}`;
      const row: MockTransactionRow = {
        id,
        userId: args.data.userId,
        walletId: args.data.walletId,
        toWalletId: args.data.toWalletId ?? null,
        categoryId: args.data.categoryId ?? null,
        type: args.data.type,
        amount: args.data.amount,
        merchant: args.data.merchant ?? null,
        note: args.data.note ?? null,
        source: args.data.source,
        transactionDate: new Date(args.data.transactionDate.getTime()),
      };
      state.transactions.push(row);
      return { id };
    },
    async deleteMany(args: { where: { id: string; userId: string } }) {
      const before = state.transactions.length;
      state.transactions = state.transactions.filter(
        (t) => !(t.id === args.where.id && t.userId === args.where.userId)
      );
      return { count: before - state.transactions.length };
    },
  },

  dormBill: {
    async findFirst(args: {
      where: { id: string; userId: string };
      select?: {
        id?: boolean;
        shares?: { where?: { isSettled?: boolean }; select?: { id?: boolean } };
      };
    }) {
      const bill = state.dormBills.find(
        (b) => b.id === args.where.id && b.userId === args.where.userId
      );
      if (!bill) return null;

      const settledFilter = args.select?.shares?.where?.isSettled;
      const shares = state.dormShares
        .filter(
          (sh) =>
            sh.billId === bill.id &&
            (settledFilter === undefined || sh.isSettled === settledFilter)
        )
        .map((sh) => ({ id: sh.id }));

      return { id: bill.id, shares };
    },
    async deleteMany(args: { where: { id: string; userId: string } }) {
      const targetIds = new Set(
        state.dormBills
          .filter((b) => b.id === args.where.id && b.userId === args.where.userId)
          .map((b) => b.id)
      );
      if (targetIds.size === 0) {
        return { count: 0 };
      }
      state.dormBills = state.dormBills.filter((b) => !targetIds.has(b.id));
      state.dormShares = state.dormShares.filter((sh) => !targetIds.has(sh.billId));
      return { count: targetIds.size };
    },
  },

  dormBillShare: {
    async findFirst(args: {
      where: { id: string; bill: { userId: string } };
    }) {
      const share = state.dormShares.find((sh) => sh.id === args.where.id);
      if (!share) return null;
      const bill = state.dormBills.find(
        (b) => b.id === share.billId && b.userId === args.where.bill.userId
      );
      if (!bill) return null;
      return {
        isSettled: share.isSettled,
        amount: share.amount,
        bill: { title: bill.title, paidByMe: bill.paidByMe },
        friend: { name: share.friendName },
      };
    },
    async deleteMany(args: { where: { billId: string; isSettled: boolean } }) {
      const before = state.dormShares.length;
      state.dormShares = state.dormShares.filter(
        (sh) =>
          !(
            sh.billId === args.where.billId &&
            sh.isSettled === args.where.isSettled
          )
      );
      return { count: before - state.dormShares.length };
    },
    async count(args: { where: { billId: string; isSettled: boolean } }) {
      return state.dormShares.filter(
        (sh) =>
          sh.billId === args.where.billId &&
          sh.isSettled === args.where.isSettled
      ).length;
    },
    async updateMany(args: {
      where: { id: string; isSettled: boolean; bill: { userId: string } };
      data: {
        isSettled: boolean;
        settledAt: Date | null;
        settledWalletId: string | null;
      };
    }) {
      let count = 0;
      for (const share of state.dormShares) {
        if (share.id !== args.where.id || share.isSettled !== args.where.isSettled) {
          continue;
        }
        const bill = state.dormBills.find(
          (b) => b.id === share.billId && b.userId === args.where.bill.userId
        );
        if (!bill) continue;
        count += 1;
        share.isSettled = args.data.isSettled;
        share.settledAt = args.data.settledAt;
        share.settledWalletId = args.data.settledWalletId;
      }
      return { count };
    },
  },
};

const mockPrisma = {
  ...mockTx,
  async $transaction<T>(fn: (tx: typeof mockTx) => Promise<T>): Promise<T> {
    transactionCallCount += 1;
    const snapshot = cloneState(state);
    try {
      return await fn(mockTx);
    } catch (err) {
      state = snapshot;
      throw err;
    }
  },
};

const revalidatePathMock = mock((_path: string) => {});

mock.module('next/cache', () => ({
  revalidatePath: revalidatePathMock,
}));

mock.module('@/lib/auth', () => ({
  auth: async () =>
    currentSessionUserId ? { user: { id: currentSessionUserId } } : null,
}));

mock.module('@/lib/prisma', () => ({
  prisma: mockPrisma,
}));

const { createTransaction, deleteTransaction } = await import(
  '@/actions/financeActions'
);
const { deleteDormBill, settleDormShare } = await import('@/actions/dormActions');

beforeEach(() => {
  currentSessionUserId = 'user_a';
  transactionCallCount = 0;
  failSourceReversalWalletId = null;
  idSeq = 1;
  revalidatePathMock.mockClear();
  state = {
    wallets: [
      { id: 'w_a1', userId: 'user_a', balance: 1000, isArchived: false },
      { id: 'w_a2', userId: 'user_a', balance: 200, isArchived: false },
      { id: 'w_b1', userId: 'user_b', balance: 5000, isArchived: false },
    ],
    categories: [{ id: 'cat_a1', userId: 'user_a' }],
    transactions: [
      {
        id: 'tx_transfer_1',
        userId: 'user_a',
        walletId: 'w_a1',
        toWalletId: 'w_a2',
        categoryId: null,
        type: 'transfer',
        amount: 300,
        merchant: 'โอนระหว่างกระเป๋า',
        note: null,
        source: 'manual',
        transactionDate: new Date('2026-12-16T12:00:00.000Z'),
      },
    ],
    dormBills: [
      { id: 'bill_settled', userId: 'user_a', title: 'ค่าไฟ', paidByMe: true },
      { id: 'bill_open', userId: 'user_a', title: 'ค่าน้ำ', paidByMe: true },
      { id: 'bill_other', userId: 'user_b', title: 'ค่าเน็ต', paidByMe: true },
    ],
    dormShares: [
      {
        id: 'share_settled',
        billId: 'bill_settled',
        friendId: 'f_1',
        friendName: 'ต้น',
        amount: 250,
        isSettled: true,
        settledAt: new Date('2026-12-15T12:00:00.000Z'),
        settledWalletId: 'w_a1',
      },
      {
        id: 'share_open',
        billId: 'bill_open',
        friendId: 'f_1',
        friendName: 'ต้น',
        amount: 150,
        isSettled: false,
        settledAt: null,
        settledWalletId: null,
      },
      {
        id: 'share_other',
        billId: 'bill_other',
        friendId: 'f_b',
        friendName: 'บี',
        amount: 400,
        isSettled: false,
        settledAt: null,
        settledWalletId: null,
      },
    ],
  };
});

describe('server action security & atomicity orchestration', () => {
  describe('createTransaction', () => {
    it('rejects unauthenticated caller without entering a transaction', async () => {
      currentSessionUserId = null;
      const result = await createTransaction({
        type: 'expense',
        amount: 100,
        walletId: 'w_a1',
        transactionDate: '2026-12-16',
      });

      expect(result.ok).toBe(false);
      expect(transactionCallCount).toBe(0);
    });

    it('rejects cross-user source and target wallet IDOR without calling $transaction', async () => {
      const sourceIdor = await createTransaction({
        type: 'expense',
        amount: 100,
        walletId: 'w_b1',
        transactionDate: '2026-12-16',
      });
      expect(sourceIdor.ok).toBe(false);

      const targetIdor = await createTransaction({
        type: 'transfer',
        amount: 100,
        walletId: 'w_a1',
        toWalletId: 'w_b1',
        transactionDate: '2026-12-16',
      });
      expect(targetIdor.ok).toBe(false);
      expect(transactionCallCount).toBe(0);
    });

    it('rejects self-transfer without calling $transaction', async () => {
      const result = await createTransaction({
        type: 'transfer',
        amount: 100,
        walletId: 'w_a1',
        toWalletId: 'w_a1',
        transactionDate: '2026-12-16',
      });

      expect(result.ok).toBe(false);
      expect(transactionCallCount).toBe(0);
    });
  });

  describe('deleteTransaction', () => {
    it('atomically restores source wallet (+amount) and reverses destination (-amount) for transfers', async () => {
      const result = await deleteTransaction('tx_transfer_1');

      expect(result.ok).toBe(true);
      expect(state.transactions).toHaveLength(0);
      expect(state.wallets.find((w) => w.id === 'w_a1')?.balance).toBe(1300);
      expect(state.wallets.find((w) => w.id === 'w_a2')?.balance).toBe(-100);
    });

    it('rolls back deletion and returns ok:false when source wallet reversal fails', async () => {
      failSourceReversalWalletId = 'w_a1';
      const result = await deleteTransaction('tx_transfer_1');

      expect(result.ok).toBe(false);
      expect(state.transactions).toHaveLength(1);
      expect(state.wallets.find((w) => w.id === 'w_a1')?.balance).toBe(1000);
      expect(state.wallets.find((w) => w.id === 'w_a2')?.balance).toBe(200);
    });
  });

  describe('deleteDormBill', () => {
    it('blocks deletion when a settled share exists and rolls back unsettled deletes', async () => {
      state.dormShares.push({
        id: 'share_settled_open_sibling',
        billId: 'bill_settled',
        friendId: 'f_2',
        friendName: 'เพื่อนอีกคน',
        amount: 75,
        isSettled: false,
        settledAt: null,
        settledWalletId: null,
      });

      const result = await deleteDormBill('bill_settled');

      expect(result.ok).toBe(false);
      expect(state.dormBills.some((b) => b.id === 'bill_settled')).toBe(true);
      expect(state.dormShares.some((s) => s.id === 'share_settled')).toBe(true);
      expect(
        state.dormShares.some((s) => s.id === 'share_settled_open_sibling')
      ).toBe(true);
    });

    it('succeeds when no shares are settled', async () => {
      const result = await deleteDormBill('bill_open');

      expect(result.ok).toBe(true);
      expect(state.dormBills.some((b) => b.id === 'bill_open')).toBe(false);
      expect(state.dormShares.some((s) => s.id === 'share_open')).toBe(false);
    });
  });

  describe('settleDormShare', () => {
    it('rejects cross-user shareId', async () => {
      const result = await settleDormShare('share_other', 'w_a1');

      expect(result.ok).toBe(false);
      expect(state.dormShares.find((s) => s.id === 'share_other')?.isSettled).toBe(
        false
      );
      expect(state.wallets.find((w) => w.id === 'w_a1')?.balance).toBe(1000);
    });

    it('rejects double-settle when updateMany returns count 0', async () => {
      const [first, second] = await Promise.all([
        settleDormShare('share_open', 'w_a1'),
        settleDormShare('share_open', 'w_a1'),
      ]);

      expect(first.ok).toBe(true);
      expect(second.ok).toBe(false);
      expect(state.wallets.find((w) => w.id === 'w_a1')?.balance).toBe(1150);
      expect(state.transactions.filter((t) => t.source === 'dorm_settle')).toHaveLength(
        1
      );
    });
  });
});

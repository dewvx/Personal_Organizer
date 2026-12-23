'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Archive,
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  ScanLine,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  archiveWallet,
  createCategory,
  createTransaction,
  createWallet,
  deleteCategory,
  deleteTransaction,
  upsertMonthlyBudget,
} from '@/actions/financeActions';
import { formatBaht } from '@/lib/format';

export interface FinanceWallet {
  id: string;
  name: string;
  type: string;
  balance: number;
  color: string;
}

export interface FinanceCategory {
  id: string;
  name: string;
  type: 'expense' | 'income' | 'general';
  color: string;
  monthlyBudget: number | null;
}

export interface FinanceMonthlyBudget {
  id: string;
  categoryId: string | null;
  yearMonth: string;
  budgetAmount: number;
}

export interface FinanceTransaction {
  id: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  merchant: string | null;
  note: string | null;
  source: 'manual' | 'ai_slip' | 'dorm_settle';
  referenceCode: string | null;
  transactionDate: string;
  wallet: { id: string; name: string };
  toWallet: { id: string; name: string } | null;
  category: { id: string; name: string; color: string } | null;
}

interface FinanceClientProps {
  wallets: FinanceWallet[];
  categories: FinanceCategory[];
  monthlyBudgets: FinanceMonthlyBudget[];
  spentByCategory: Record<string, number>;
  totalMonthlyExpense: number;
  transactions: FinanceTransaction[];
  currentYearMonth: string;
  todayIso: string;
}

type FeedbackState = {
  type: 'success' | 'error';
  message: string;
} | null;

type TxFilter = 'all' | 'expense' | 'income' | 'transfer';

const COLOR_PALETTE = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
  '#64748B',
];

const WALLET_TYPE_LABELS: Record<string, string> = {
  cash: 'เงินสด',
  bank: 'บัญชีธนาคาร',
  ewallet: 'อีวอลเล็ต',
  credit: 'บัตรเครดิต',
  savings: 'เงินออม',
};

const CATEGORY_TYPE_LABELS: Record<'expense' | 'income' | 'general', string> = {
  expense: 'รายจ่าย',
  income: 'รายรับ',
  general: 'ทั่วไป',
};

function ColorSwatches({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (color: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {COLOR_PALETTE.map((hex) => (
        <button
          key={hex}
          type="button"
          disabled={disabled}
          onClick={() => onChange(hex)}
          aria-label={`เลือกสี ${hex}`}
          className={`h-6 w-6 rounded-full border-2 transition ${
            value === hex ? 'scale-110 border-slate-900' : 'border-transparent'
          }`}
          style={{ backgroundColor: hex }}
        />
      ))}
    </div>
  );
}

function BudgetProgressRow({
  label,
  color,
  spent,
  budget,
  isOverride,
  isEditing,
  editValue,
  isBusy,
  onStartEdit,
  onEditChange,
  onSave,
  onCancel,
}: {
  label: string;
  color: string;
  spent: number;
  budget: number | null;
  isOverride: boolean;
  isEditing: boolean;
  editValue: string;
  isBusy: boolean;
  onStartEdit: () => void;
  onEditChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const hasBudget = budget !== null && budget > 0;
  const percent = hasBudget ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
  const isOver = hasBudget && spent > budget;
  const isWarning = hasBudget && !isOver && spent >= budget * 0.8;

  const barColor = isOver
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span className="text-sm font-semibold text-slate-800">{label}</span>
          {isOverride && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700">
              กำหนดเฉพาะเดือนนี้
            </span>
          )}
        </div>

        {isEditing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSave();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              min="0"
              step="0.01"
              autoFocus
              value={editValue}
              onChange={(e) => onEditChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onCancel();
                }
              }}
              disabled={isBusy}
              placeholder="งบ (บาท)"
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              <span>บันทึก</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
              aria-label="ยกเลิก"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-600">
              ใช้ไป {formatBaht(spent)}
              {budget !== null ? ` / ${formatBaht(budget)}` : ' (ยังไม่ตั้งงบ)'}
            </span>
            <button
              type="button"
              disabled={isBusy}
              onClick={onStartEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600 disabled:opacity-50"
            >
              <Pencil className="h-3 w-3" />
              <span>{budget !== null ? 'แก้ไข' : 'ตั้งงบ'}</span>
            </button>
          </div>
        )}
      </div>

      {hasBudget && (
        <div className="mt-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${barColor}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px]">
            <span className={isOver ? 'font-semibold text-rose-600' : 'text-slate-500'}>
              {isOver
                ? `เกินงบ ${formatBaht(spent - budget)}`
                : `คงเหลือ ${formatBaht(budget - spent)}`}
            </span>
            <span className="font-medium text-slate-500">
              {Math.round((spent / budget) * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function FinanceClient({
  wallets,
  categories,
  monthlyBudgets,
  spentByCategory,
  totalMonthlyExpense,
  transactions,
  currentYearMonth,
  todayIso,
}: FinanceClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  // Add wallet form state
  const [showWalletForm, setShowWalletForm] = useState(false);
  const [walletName, setWalletName] = useState('');
  const [walletType, setWalletType] = useState('cash');
  const [walletBalance, setWalletBalance] = useState('0');
  const [walletColor, setWalletColor] = useState(COLOR_PALETTE[0]);

  // Quick transaction form state
  const [txType, setTxType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txWalletId, setTxWalletId] = useState(wallets[0]?.id ?? '');
  const [txToWalletId, setTxToWalletId] = useState(wallets[1]?.id ?? '');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txMerchant, setTxMerchant] = useState('');
  const [txNote, setTxNote] = useState('');
  const [txDate, setTxDate] = useState(todayIso);

  // Add category form state
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'expense' | 'income' | 'general'>('expense');
  const [catColor, setCatColor] = useState(COLOR_PALETTE[1]);
  const [catBudget, setCatBudget] = useState('');

  // Inline budget editing state: key is 'overall' or categoryId
  const [editingBudgetKey, setEditingBudgetKey] = useState<string | null>(null);
  const [editingBudgetAmount, setEditingBudgetAmount] = useState('');

  // Transaction ledger filter
  const [txFilter, setTxFilter] = useState<TxFilter>('all');

  const isBusy = submitting || isPending;

  // Resolve active wallet / category selections safely after refreshes or deletions
  const activeWalletId = wallets.some((w) => w.id === txWalletId)
    ? txWalletId
    : (wallets[0]?.id ?? '');

  const transferTargetWallets = wallets.filter((w) => w.id !== activeWalletId);
  const activeToWalletId = transferTargetWallets.some((w) => w.id === txToWalletId)
    ? txToWalletId
    : (transferTargetWallets[0]?.id ?? '');

  const availableCategories = categories.filter(
    (c) => c.type === txType || c.type === 'general'
  );
  const activeCategoryId = availableCategories.some((c) => c.id === txCategoryId)
    ? txCategoryId
    : '';

  const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);

  const budgetOverrideMap = new Map<string | null, number>();
  for (const item of monthlyBudgets) {
    budgetOverrideMap.set(item.categoryId, item.budgetAmount);
  }
  const overallBudget = budgetOverrideMap.get(null) ?? null;
  const budgetCategories = categories.filter(
    (c) => c.type === 'expense' || c.type === 'general'
  );

  const filteredTransactions =
    txFilter === 'all'
      ? transactions
      : transactions.filter((tx) => tx.type === txFilter);

  async function executeAction(
    actionFn: () => Promise<{ ok: true } | { ok: false; error: string }>,
    successMessage: string,
    onSuccess?: () => void
  ) {
    setFeedback(null);
    setSubmitting(true);
    try {
      const result = await actionFn();
      if (!result.ok) {
        setFeedback({ type: 'error', message: result.error });
        return;
      }
      onSuccess?.();
      setFeedback({ type: 'success', message: successMessage });
      startTransition(() => {
        router.refresh();
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'เกิดข้อผิดพลาดในการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง',
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleCreateWallet(e: React.FormEvent) {
    e.preventDefault();
    const numericBalance = Number(walletBalance || '0');
    if (!Number.isFinite(numericBalance) || numericBalance < 0) {
      setFeedback({ type: 'error', message: 'กรุณาระบุยอดเงินเริ่มต้นที่ถูกต้อง (0 ขึ้นไป)' });
      return;
    }

    void executeAction(
      () =>
        createWallet({
          name: walletName,
          type: walletType,
          balance: numericBalance,
          color: walletColor,
        }),
      'เพิ่มกระเป๋าเงินเรียบร้อยแล้ว',
      () => {
        setWalletName('');
        setWalletType('cash');
        setWalletBalance('0');
        setShowWalletForm(false);
      }
    );
  }

  function handleArchiveWallet(walletId: string) {
    if (!window.confirm('ต้องการเก็บถาวรกระเป๋าเงินนี้หรือไม่?')) return;
    void executeAction(
      () => archiveWallet(walletId),
      'เก็บถาวรกระเป๋าเงินเรียบร้อยแล้ว'
    );
  }

  function handleCreateTransaction(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(txAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({ type: 'error', message: 'กรุณาระบุจำนวนเงินที่มากกว่า 0' });
      return;
    }
    if (!activeWalletId) {
      setFeedback({ type: 'error', message: 'กรุณาสร้างกระเป๋าเงินก่อนบันทึกรายการ' });
      return;
    }
    if (txType === 'transfer' && (!activeToWalletId || activeToWalletId === activeWalletId)) {
      setFeedback({
        type: 'error',
        message: 'กรุณาเลือกกระเป๋าเงินปลายทางที่แตกต่างจากต้นทาง',
      });
      return;
    }

    void executeAction(
      () =>
        createTransaction({
          type: txType,
          amount: numericAmount,
          walletId: activeWalletId,
          toWalletId: txType === 'transfer' ? activeToWalletId : null,
          categoryId: txType === 'transfer' ? null : activeCategoryId || null,
          merchant: txMerchant.trim() || null,
          note: txNote.trim() || null,
          transactionDate: txDate,
        }),
      'บันทึกรายการเรียบร้อยแล้ว',
      () => {
        setTxAmount('');
        setTxMerchant('');
        setTxNote('');
      }
    );
  }

  function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    let parsedBudget: number | null = null;
    if (catBudget.trim() !== '') {
      const numeric = Number(catBudget);
      if (!Number.isFinite(numeric) || numeric < 0) {
        setFeedback({ type: 'error', message: 'งบประมาณต้องเป็นตัวเลขที่ไม่ติดลบ' });
        return;
      }
      parsedBudget = numeric;
    }

    void executeAction(
      () =>
        createCategory({
          name: catName,
          type: catType,
          color: catColor,
          monthlyBudget: parsedBudget,
        }),
      'เพิ่มหมวดหมู่เรียบร้อยแล้ว',
      () => {
        setCatName('');
        setCatType('expense');
        setCatBudget('');
        setShowCategoryForm(false);
      }
    );
  }

  function handleDeleteCategory(categoryId: string) {
    if (!window.confirm('ต้องการลบหมวดหมู่นี้หรือไม่?')) return;
    void executeAction(
      () => deleteCategory(categoryId),
      'ลบหมวดหมู่เรียบร้อยแล้ว'
    );
  }

  function handleSaveBudget(categoryId: string | null) {
    const numeric = Number(editingBudgetAmount);
    if (editingBudgetAmount.trim() === '' || !Number.isFinite(numeric) || numeric < 0) {
      setFeedback({ type: 'error', message: 'กรุณาระบุงบประมาณที่ถูกต้อง (0 ขึ้นไป)' });
      return;
    }

    void executeAction(
      () =>
        upsertMonthlyBudget({
          categoryId,
          yearMonth: currentYearMonth,
          budgetAmount: numeric,
        }),
      'บันทึกงบประมาณเรียบร้อยแล้ว',
      () => {
        setEditingBudgetKey(null);
        setEditingBudgetAmount('');
      }
    );
  }

  function handleDeleteTransaction(transactionId: string) {
    if (!window.confirm('ต้องการลบรายการนี้หรือไม่? ยอดเงินในกระเป๋าที่เกี่ยวข้องจะถูกปรับคืนโดยอัตโนมัติ')) {
      return;
    }
    void executeAction(
      () => deleteTransaction(transactionId),
      'ลบรายการและปรับยอดกระเป๋าเงินเรียบร้อยแล้ว'
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            การเงิน กระเป๋า &amp; งบประมาณ
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            จัดการกระเป๋าเงิน โอนเงินระหว่างกระเป๋า ตั้งงบประมาณรายเดือน และตรวจสอบรายการทั้งหมด
          </p>
        </div>

        <Link
          href="/scan"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <ScanLine className="h-4 w-4" />
          <span>สแกนสลิป AI</span>
        </Link>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Section 1: Wallets */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">
                ยอดเงินรวมทุกกระเป๋า ({wallets.length} กระเป๋า)
              </p>
              <p className="text-2xl font-bold text-slate-900">
                {formatBaht(totalBalance)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setShowWalletForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{showWalletForm ? 'ปิดฟอร์ม' : 'เพิ่มกระเป๋า'}</span>
          </button>
        </div>

        {showWalletForm && (
          <form
            onSubmit={handleCreateWallet}
            className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                ชื่อกระเป๋าเงิน *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={walletName}
                onChange={(e) => setWalletName(e.target.value)}
                disabled={isBusy}
                placeholder="เช่น เงินสด, SCB, TrueMoney"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                ประเภท
              </label>
              <select
                value={walletType}
                onChange={(e) => setWalletType(e.target.value)}
                disabled={isBusy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="cash">เงินสด (Cash)</option>
                <option value="bank">บัญชีธนาคาร (Bank)</option>
                <option value="ewallet">อีวอลเล็ต (E-Wallet)</option>
                <option value="credit">บัตรเครดิต (Credit)</option>
                <option value="savings">เงินออม (Savings)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                ยอดเงินเริ่มต้น (บาท)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={walletBalance}
                onChange={(e) => setWalletBalance(e.target.value)}
                disabled={isBusy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-col justify-between gap-2">
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-700">
                  สีประจำกระเป๋า
                </span>
                <ColorSwatches
                  value={walletColor}
                  onChange={setWalletColor}
                  disabled={isBusy}
                />
              </div>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>สร้างกระเป๋า</span>
              </button>
            </div>
          </form>
        )}

        {wallets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
            ยังไม่มีกระเป๋าเงิน กดปุ่ม &ldquo;เพิ่มกระเป๋า&rdquo; เพื่อเริ่มต้นใช้งาน
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {wallets.map((wallet) => (
              <div
                key={wallet.id}
                className="flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: wallet.color }}
                    />
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {wallet.name}
                    </p>
                  </div>
                  <p className="mt-1.5 text-xl font-bold text-slate-900">
                    {formatBaht(wallet.balance)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {WALLET_TYPE_LABELS[wallet.type] ?? wallet.type}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleArchiveWallet(wallet.id)}
                  title="เก็บถาวรกระเป๋าเงิน"
                  aria-label={`เก็บถาวร ${wallet.name}`}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-50"
                >
                  <Archive className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Middle Grid: Quick Add Transaction + Monthly Budgets */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Section 2: Quick Add Transaction */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">
            บันทึกรายการด่วน
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            บันทึกรายรับ รายจ่าย หรือโอนเงินระหว่างกระเป๋า
          </p>

          {/* Segmented Type Selector */}
          <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { value: 'expense', label: 'รายจ่าย', icon: ArrowDownRight },
                { value: 'income', label: 'รายรับ', icon: ArrowUpRight },
                { value: 'transfer', label: 'โอนเงิน', icon: ArrowRightLeft },
              ] as const
            ).map(({ value, label, icon: Icon }) => {
              const active = txType === value;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={isBusy}
                  onClick={() => setTxType(value)}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleCreateTransaction} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  จำนวนเงิน (บาท) *
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  disabled={isBusy}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  วันที่ *
                </label>
                <input
                  type="date"
                  required
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  disabled={isBusy}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {txType === 'transfer' ? 'จากกระเป๋า *' : 'กระเป๋าเงิน *'}
              </label>
              <select
                value={activeWalletId}
                onChange={(e) => setTxWalletId(e.target.value)}
                disabled={isBusy || wallets.length === 0}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
              >
                {wallets.length === 0 ? (
                  <option value="">กรุณาเพิ่มกระเป๋าเงินก่อน</option>
                ) : (
                  wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatBaht(w.balance)})
                    </option>
                  ))
                )}
              </select>
            </div>

            {txType === 'transfer' ? (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  ไปยังกระเป๋า *
                </label>
                <select
                  value={activeToWalletId}
                  onChange={(e) => setTxToWalletId(e.target.value)}
                  disabled={isBusy || transferTargetWallets.length === 0}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                >
                  {transferTargetWallets.length === 0 ? (
                    <option value="">ต้องมีอย่างน้อย 2 กระเป๋าเพื่อโอนเงิน</option>
                  ) : (
                    transferTargetWallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({formatBaht(w.balance)})
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  หมวดหมู่
                </label>
                <select
                  value={activeCategoryId}
                  onChange={(e) => setTxCategoryId(e.target.value)}
                  disabled={isBusy}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">ไม่ระบุหมวดหมู่</option>
                  {availableCategories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {txType === 'transfer' ? 'หัวข้อการโอน' : 'ร้านค้า / ชื่อรายการ'}
              </label>
              <input
                type="text"
                maxLength={255}
                value={txMerchant}
                onChange={(e) => setTxMerchant(e.target.value)}
                disabled={isBusy}
                placeholder={
                  txType === 'transfer'
                    ? 'เช่น เติมเงินเข้ากระเป๋าใช้จ่าย'
                    : 'เช่น 7-Eleven, ค่าอาหารกลางวัน'
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                หมายเหตุ (ไม่บังคับ)
              </label>
              <input
                type="text"
                maxLength={1000}
                value={txNote}
                onChange={(e) => setTxNote(e.target.value)}
                disabled={isBusy}
                placeholder="รายละเอียดเพิ่มเติม..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={
                isBusy ||
                wallets.length === 0 ||
                (txType === 'transfer' && transferTargetWallets.length === 0)
              }
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {txType === 'transfer'
                  ? 'ยืนยันโอนเงินระหว่างกระเป๋า'
                  : 'บันทึกรายการ'}
              </span>
            </button>
          </form>
        </section>

        {/* Section 3: Monthly Budgets */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  งบประมาณประจำเดือน ({currentYearMonth})
                </h2>
                <p className="text-xs text-slate-500">
                  ติดตามรายจ่ายเทียบงบที่ตั้งไว้ทั้งภาพรวมและรายหมวดหมู่
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {/* Overall monthly budget */}
            <BudgetProgressRow
              label="งบประมาณรวมทั้งเดือน"
              color="#6366F1"
              spent={totalMonthlyExpense}
              budget={overallBudget}
              isOverride={false}
              isEditing={editingBudgetKey === 'overall'}
              editValue={editingBudgetAmount}
              isBusy={isBusy}
              onStartEdit={() => {
                setEditingBudgetKey('overall');
                setEditingBudgetAmount(
                  overallBudget !== null ? String(overallBudget) : ''
                );
              }}
              onEditChange={setEditingBudgetAmount}
              onSave={() => handleSaveBudget(null)}
              onCancel={() => {
                setEditingBudgetKey(null);
                setEditingBudgetAmount('');
              }}
            />

            {/* Per-category budgets */}
            {budgetCategories.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                ยังไม่มีหมวดหมู่รายจ่ายสำหรับตั้งงบประมาณ
              </p>
            ) : (
              budgetCategories.map((cat) => {
                const overrideBudget = budgetOverrideMap.get(cat.id);
                const effectiveBudget =
                  overrideBudget !== undefined ? overrideBudget : cat.monthlyBudget;
                const spent = spentByCategory[cat.id] ?? 0;

                return (
                  <BudgetProgressRow
                    key={cat.id}
                    label={cat.name}
                    color={cat.color}
                    spent={spent}
                    budget={effectiveBudget}
                    isOverride={overrideBudget !== undefined}
                    isEditing={editingBudgetKey === cat.id}
                    editValue={editingBudgetAmount}
                    isBusy={isBusy}
                    onStartEdit={() => {
                      setEditingBudgetKey(cat.id);
                      setEditingBudgetAmount(
                        effectiveBudget !== null ? String(effectiveBudget) : ''
                      );
                    }}
                    onEditChange={setEditingBudgetAmount}
                    onSave={() => handleSaveBudget(cat.id)}
                    onCancel={() => {
                      setEditingBudgetKey(null);
                      setEditingBudgetAmount('');
                    }}
                  />
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Section 4: Categories Manager */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                หมวดหมู่ ({categories.length})
              </h2>
              <p className="text-xs text-slate-500">
                จัดการหมวดหมู่รายรับ รายจ่าย และงบประมาณเริ่มต้น
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => setShowCategoryForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{showCategoryForm ? 'ปิดฟอร์ม' : 'เพิ่มหมวดหมู่'}</span>
          </button>
        </div>

        {showCategoryForm && (
          <form
            onSubmit={handleCreateCategory}
            className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                ชื่อหมวดหมู่ *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                disabled={isBusy}
                placeholder="เช่น ค่าอาหาร, ค่าเดินทาง"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                ประเภท
              </label>
              <select
                value={catType}
                onChange={(e) =>
                  setCatType(e.target.value as 'expense' | 'income' | 'general')
                }
                disabled={isBusy}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              >
                <option value="expense">รายจ่าย</option>
                <option value="income">รายรับ</option>
                <option value="general">ทั่วไป</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                งบรายเดือนเริ่มต้น (ไม่บังคับ)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={catBudget}
                onChange={(e) => setCatBudget(e.target.value)}
                disabled={isBusy}
                placeholder="เช่น 5000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-col justify-between gap-2">
              <div>
                <span className="mb-1 block text-xs font-medium text-slate-700">
                  สีหมวดหมู่
                </span>
                <ColorSwatches
                  value={catColor}
                  onChange={setCatColor}
                  disabled={isBusy}
                />
              </div>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>สร้างหมวดหมู่</span>
              </button>
            </div>
          </form>
        )}

        {categories.length === 0 ? (
          <p className="mt-4 text-center text-sm text-slate-500">
            ยังไม่มีหมวดหมู่
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-2 text-xs"
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span className="font-semibold text-slate-800">{cat.name}</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500">
                  {CATEGORY_TYPE_LABELS[cat.type]}
                </span>
                {cat.monthlyBudget !== null && (
                  <span className="text-[11px] text-slate-500">
                    งบ {formatBaht(cat.monthlyBudget)}
                  </span>
                )}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDeleteCategory(cat.id)}
                  aria-label={`ลบหมวดหมู่ ${cat.name}`}
                  className="rounded-full p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 5: Transaction Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">
              ประวัติรายการล่าสุด ({filteredTransactions.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: 'all', label: 'ทั้งหมด' },
                { value: 'expense', label: 'รายจ่าย' },
                { value: 'income', label: 'รายรับ' },
                { value: 'transfer', label: 'โอนเงิน' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTxFilter(tab.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  txFilter === tab.value
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-600">
              ไม่มีรายการธุรกรรมในตัวกรองนี้
            </p>
            <p className="mt-1 text-xs text-slate-400">
              ลองบันทึกรายการใหม่ด้านบน หรือสแกนสลิปด้วย Gemini AI
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTransactions.map((tx) => {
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
                      {tx.transactionDate} • {tx.wallet.name}
                      {isTransfer && tx.toWallet ? ` → ${tx.toWallet.name}` : ''}
                      {tx.merchant && tx.note ? ` • ${tx.note}` : ''}
                      {tx.referenceCode ? ` • Ref: ${tx.referenceCode}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <p className={`text-sm font-bold ${amountColor}`}>
                      {amountPrefix}
                      {formatBaht(tx.amount)}
                    </p>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteTransaction(tx.id)}
                      aria-label={`ลบรายการ ${title}`}
                      title="ลบรายการ"
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

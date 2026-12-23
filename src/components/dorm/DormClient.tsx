'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import {
  createDormBill,
  createDormFriend,
  deleteDormBill,
  deleteDormFriend,
  settleDormShare,
  toggleDormMode,
  unsettleDormShare,
} from '@/actions/dormActions';
import { buildLineDebtSummary, type DormDebtSummary } from '@/lib/dorm-debt';
import { calculateSplitAmounts, type DailyDormBudgetResult } from '@/lib/finance-math';
import { formatBaht } from '@/lib/format';

export interface DormWalletOption {
  id: string;
  name: string;
  balance: number;
  color: string;
}

export interface DormFriendItem {
  id: string;
  name: string;
  nickname: string | null;
  phone: string | null;
  promptpayNumber: string | null;
  note: string | null;
}

export interface DormBillShareItem {
  id: string;
  friendId: string;
  amount: number;
  isSettled: boolean;
  settledAt: string | null;
  settledWalletId: string | null;
  settledWallet: { id: string; name: string } | null;
  friend: {
    id: string;
    name: string;
    promptpayNumber: string | null;
  };
}

export interface DormBillItem {
  id: string;
  title: string;
  totalAmount: number;
  paidByMe: boolean;
  payerFriendId: string | null;
  payerFriend: { id: string; name: string } | null;
  walletId: string | null;
  wallet: { id: string; name: string } | null;
  billDate: string;
  splitType: string;
  note: string | null;
  shares: DormBillShareItem[];
}

interface DormClientProps {
  dormModeEnabled: boolean;
  todayIso: string;
  availableBalance: number;
  spentToday: number;
  dailyBudget: DailyDormBudgetResult;
  debtSummary: DormDebtSummary;
  wallets: DormWalletOption[];
  friends: DormFriendItem[];
  bills: DormBillItem[];
}

type ActiveTab = 'bills' | 'friends';

type FeedbackState = {
  type: 'success' | 'error';
  message: string;
} | null;

const BUDGET_STATUS_META: Record<
  DailyDormBudgetResult['status'],
  { label: string; badgeClass: string; textClass: string }
> = {
  safe: {
    label: 'ปลอดภัย (Safe)',
    badgeClass: 'bg-emerald-100 text-emerald-700',
    textClass: 'text-emerald-600',
  },
  warning: {
    label: 'ใกล้เต็มงบวันนี้ (Warning)',
    badgeClass: 'bg-amber-100 text-amber-800',
    textClass: 'text-amber-600',
  },
  over: {
    label: 'เกินงบวันนี้ (Over)',
    badgeClass: 'bg-rose-100 text-rose-700',
    textClass: 'text-rose-600',
  },
};

export function DormClient({
  dormModeEnabled,
  todayIso,
  availableBalance,
  spentToday,
  dailyBudget,
  debtSummary,
  wallets,
  friends,
  bills,
}: DormClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<ActiveTab>('bills');
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [copiedLine, setCopiedLine] = useState(false);

  // Add Bill form state
  const [showBillForm, setShowBillForm] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billTotal, setBillTotal] = useState('');
  const [billDate, setBillDate] = useState(todayIso);
  const [paidByMe, setPaidByMe] = useState(true);
  const [payerFriendId, setPayerFriendId] = useState(friends[0]?.id ?? '');
  const [splitType, setSplitType] = useState<'equal' | 'custom'>('equal');
  const [includeMe, setIncludeMe] = useState(true);
  const [selectedFriendIds, setSelectedFriendIds] = useState<string[]>([]);
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>({});
  const [myShareAmount, setMyShareAmount] = useState('');
  const [billWalletId, setBillWalletId] = useState('');
  const [billNote, setBillNote] = useState('');

  // Per-share selected wallet for settling
  const [settleWalletByShare, setSettleWalletByShare] = useState<Record<string, string>>({});

  // Add Friend form state
  const [friendName, setFriendName] = useState('');
  const [friendNickname, setFriendNickname] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [friendPromptPay, setFriendPromptPay] = useState('');
  const [friendNote, setFriendNote] = useState('');

  const statusMeta = BUDGET_STATUS_META[dailyBudget.status];
  const effectivePayerFriendId = friends.some((f) => f.id === payerFriendId)
    ? payerFriendId
    : (friends[0]?.id ?? '');
  const effectiveSelectedFriendIds = useMemo(() => {
    const activeFriendIds = new Set(friends.map((f) => f.id));
    return selectedFriendIds.filter((id) => activeFriendIds.has(id));
  }, [friends, selectedFriendIds]);

  const equalSplitPreview = useMemo(() => {
    const parsedTotal = Number(billTotal);
    if (
      !Number.isFinite(parsedTotal) ||
      Math.round(parsedTotal * 100) <= 0 ||
      splitType !== 'equal'
    ) {
      return null;
    }

    if (paidByMe) {
      if (effectiveSelectedFriendIds.length === 0) return null;
      const count = includeMe
        ? effectiveSelectedFriendIds.length + 1
        : effectiveSelectedFriendIds.length;
      const amounts = calculateSplitAmounts(parsedTotal, count);
      if (amounts.some((a) => a <= 0)) return null;
      return {
        participantCount: count,
        perPersonText: formatBaht(amounts[amounts.length - 1]),
      };
    }

    if (!effectivePayerFriendId) return null;
    const distinctFriends = new Set([effectivePayerFriendId, ...effectiveSelectedFriendIds]);
    const count = Math.max(2, distinctFriends.size + 1);
    const amounts = calculateSplitAmounts(parsedTotal, count);
    if (amounts.some((a) => a <= 0)) return null;
    return {
      participantCount: count,
      perPersonText: formatBaht(amounts[0]),
    };
  }, [billTotal, splitType, paidByMe, effectiveSelectedFriendIds, includeMe, effectivePayerFriendId]);

  function runAction(fn: () => Promise<void>) {
    setFeedback(null);
    startTransition(fn);
  }

  function handleToggleDormMode() {
    runAction(async () => {
      const res = await toggleDormMode(!dormModeEnabled);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({
        type: 'success',
        message: res.data.dormModeEnabled
          ? 'เปิดใช้งานโหมดหอพักบนหน้าภาพรวมแล้ว'
          : 'ปิดการแสดงโหมดหอพักบนหน้าภาพรวมแล้ว',
      });
      router.refresh();
    });
  }

  async function handleCopyLineSummary() {
    const text = buildLineDebtSummary(debtSummary.byFriend);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLine(true);
      setTimeout(() => setCopiedLine(false), 2500);
    } catch {
      setFeedback({
        type: 'error',
        message: 'ไม่สามารถคัดลอกลงคลิปบอร์ดได้ กรุณาตรวจสอบสิทธิ์เบราว์เซอร์',
      });
    }
  }

  function toggleFriendSelection(friendId: string) {
    setSelectedFriendIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  }

  function resetBillForm() {
    setBillTitle('');
    setBillTotal('');
    setBillDate(todayIso);
    setPaidByMe(true);
    setPayerFriendId(friends[0]?.id ?? '');
    setSplitType('equal');
    setIncludeMe(true);
    setSelectedFriendIds([]);
    setCustomAmounts({});
    setMyShareAmount('');
    setBillWalletId('');
    setBillNote('');
  }

  function handleCreateBill(e: React.FormEvent) {
    e.preventDefault();
    const totalAmount = Number(billTotal);
    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      setFeedback({ type: 'error', message: 'กรุณาระบุยอดรวมบิลที่มากกว่า 0' });
      return;
    }

    runAction(async () => {
      const customShares =
        paidByMe && splitType === 'custom'
          ? effectiveSelectedFriendIds.map((friendId) => ({
              friendId,
              amount: Number(customAmounts[friendId] ?? 0),
            }))
          : undefined;

      const parsedMyShare =
        !paidByMe && splitType === 'custom' ? Number(myShareAmount) : undefined;

      const res = await createDormBill({
        title: billTitle,
        totalAmount,
        paidByMe,
        payerFriendId: paidByMe ? null : effectivePayerFriendId,
        walletId: billWalletId || null,
        billDate,
        splitType,
        includeMe,
        friendIds: effectiveSelectedFriendIds,
        customShares,
        myShareAmount: parsedMyShare,
        note: billNote || null,
      });

      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }

      resetBillForm();
      setShowBillForm(false);
      setFeedback({ type: 'success', message: 'สร้างบิลหารหอพักเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleSettleShare(shareId: string) {
    const walletId = settleWalletByShare[shareId] || null;
    runAction(async () => {
      const res = await settleDormShare(shareId, walletId);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({
        type: 'success',
        message: walletId
          ? 'เคลียร์ยอดและอัปเดตยอดกระเป๋าเงินเรียบร้อยแล้ว'
          : 'เคลียร์ยอดเรียบร้อยแล้ว',
      });
      router.refresh();
    });
  }

  function handleUnsettleShare(shareId: string) {
    runAction(async () => {
      const res = await unsettleDormShare(shareId);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({ type: 'success', message: 'ยกเลิกการเคลียร์ยอดเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleDeleteBill(billId: string) {
    if (!window.confirm('ต้องการลบบิลหารนี้หรือไม่?')) return;
    runAction(async () => {
      const res = await deleteDormBill(billId);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({ type: 'success', message: 'ลบบิลหารเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleCreateFriend(e: React.FormEvent) {
    e.preventDefault();
    runAction(async () => {
      const res = await createDormFriend({
        name: friendName,
        nickname: friendNickname || null,
        phone: friendPhone || null,
        promptpayNumber: friendPromptPay || null,
        note: friendNote || null,
      });

      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }

      setFriendName('');
      setFriendNickname('');
      setFriendPhone('');
      setFriendPromptPay('');
      setFriendNote('');
      if (!payerFriendId) {
        setPayerFriendId(res.data.id);
      }
      setFeedback({ type: 'success', message: 'เพิ่มเพื่อนหอพักเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleDeleteFriend(friendId: string) {
    if (!window.confirm('ต้องการลบหรือเก็บถาวรรายชื่อเพื่อนคนนี้หรือไม่?')) return;
    runAction(async () => {
      const res = await deleteDormFriend(friendId);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({ type: 'success', message: 'ลบรายชื่อเพื่อนเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header + Dorm Mode Toggle */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">โหมดหอพัก (Dorm Mode)</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              คำนวณงบใช้จ่ายรายวัน จัดการรายชื่อเพื่อน และหารบิลหอพักพร้อมสรุปส่ง LINE
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={dormModeEnabled}
          disabled={isPending}
          onClick={handleToggleDormMode}
          className={`inline-flex shrink-0 items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
            dormModeEnabled
              ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          } disabled:opacity-60`}
        >
          <span>{dormModeEnabled ? 'เปิดโหมดหอพักอยู่' : 'ปิดโหมดหอพักอยู่'}</span>
          <span
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition ${
              dormModeEnabled ? 'bg-indigo-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                dormModeEnabled ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </span>
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Daily Dorm Budget Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              งบประมาณรายวัน (Daily Dorm Budget)
            </p>
            <p className="mt-1 text-sm text-slate-500">วันนี้ใช้ได้อีก</p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <p className={`mt-2 text-3xl font-bold ${statusMeta.textClass}`}>
          {formatBaht(dailyBudget.remainingToday)}
        </p>

        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">เหลืออีกในเดือนนี้</p>
            <p className="font-semibold text-slate-900">
              {dailyBudget.remainingDaysInMonth} วัน
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">โควตาเฉลี่ยต่อวัน</p>
            <p className="font-semibold text-slate-900">
              {formatBaht(dailyBudget.dailyQuota)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">ใช้จ่ายแล้ววันนี้</p>
            <p className="font-semibold text-rose-600">{formatBaht(spentToday)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">ยอดเงินรวมทุกกระเป๋า</p>
            <p className="font-semibold text-slate-900">{formatBaht(availableBalance)}</p>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'bills'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Receipt className="h-4 w-4" />
          <span>หารบิล &amp; ยอดค้าง</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('friends')}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'friends'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="h-4 w-4" />
          <span>รายชื่อเพื่อนหอพัก ({friends.length})</span>
        </button>
      </div>

      {activeTab === 'bills' ? (
        <div className="space-y-6">
          {/* Debt Summary + Copy LINE */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">เพื่อนค้างคืนเรา (ค้างรับ)</p>
              <p className="mt-2 text-2xl font-bold text-emerald-600">
                {formatBaht(debtSummary.owedToMeTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-400">รวมยอดที่เพื่อนยังไม่ได้โอนคืน</p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-medium text-slate-500">เราค้างเพื่อน (ค้างจ่าย)</p>
              <p className="mt-2 text-2xl font-bold text-rose-600">
                {formatBaht(debtSummary.iOweTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-400">รวมยอดที่เราต้องโอนคืนเพื่อน</p>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">ส่งสรุปทวงยอดทาง LINE</p>
                <p className="mt-1 text-xs text-slate-500">
                  คัดลอกรายการค้างสุทธิรายคนพร้อมหมายเลข PromptPay
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyLineSummary}
                className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                {copiedLine ? (
                  <>
                    <Check className="h-4 w-4" />
                    <span>คัดลอกแล้ว!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>คัดลอกสรุปส่ง LINE</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Net by Friend Breakdown */}
          {debtSummary.byFriend.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900">สรุปยอดค้างสุทธิรายคน</h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {debtSummary.byFriend.map((item) => {
                  const isOwedToMe = item.netAmount > 0;
                  return (
                    <div
                      key={item.friendId}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.friendName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {item.promptpayNumber
                            ? `PromptPay: ${item.promptpayNumber}`
                            : 'ยังไม่ระบุ PromptPay'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p
                          className={`text-sm font-bold ${
                            isOwedToMe ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isOwedToMe ? '+' : '-'}
                          {formatBaht(Math.abs(item.netAmount))}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {isOwedToMe ? 'ต้องคืนเรา' : 'เราต้องคืน'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Create Bill Button & Form */}
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              รายการบิลหอพัก ({bills.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                if (showBillForm) {
                  resetBillForm();
                  setShowBillForm(false);
                } else {
                  setShowBillForm(true);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>{showBillForm ? 'ปิดฟอร์มหารบิล' : 'หารบิลใหม่'}</span>
            </button>
          </div>

          {showBillForm && (
            <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
              {friends.length === 0 ? (
                <div className="space-y-3 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    กรุณาเพิ่มรายชื่อเพื่อนหอพักก่อนสร้างบิลหารร่วมกัน
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>ไปเพิ่มเพื่อนหอพัก</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateBill} className="space-y-4">
                  <h3 className="text-base font-bold text-slate-900">สร้างบิลหารใหม่</h3>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        ชื่อบิล / รายการ *
                      </label>
                      <input
                        type="text"
                        required
                        value={billTitle}
                        onChange={(e) => setBillTitle(e.target.value)}
                        placeholder="เช่น ค่าไฟเดือนนี้, หมูกระทะหน้าหอ"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        ยอดรวมบิล (บาท) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={billTotal}
                        onChange={(e) => setBillTotal(e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        ใครเป็นคนจ่าย
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaidByMe(true)}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            paidByMe
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          ฉันจ่ายเอง
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPaidByMe(false);
                            if (!payerFriendId && friends[0]) {
                              setPayerFriendId(friends[0].id);
                            }
                          }}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            !paidByMe
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          เพื่อนจ่ายให้
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        รูปแบบการหาร
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSplitType('equal')}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            splitType === 'equal'
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          หารเท่ากัน
                        </button>
                        <button
                          type="button"
                          onClick={() => setSplitType('custom')}
                          className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                            splitType === 'custom'
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          กำหนดยอดเอง
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        วันที่บิล
                      </label>
                      <input
                        type="date"
                        value={billDate}
                        onChange={(e) => setBillDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {!paidByMe && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        เพื่อนที่เป็นคนจ่ายบิล *
                      </label>
                      <select
                        value={effectivePayerFriendId}
                        onChange={(e) => setPayerFriendId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:max-w-xs"
                      >
                        {friends.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                            {f.nickname ? ` (${f.nickname})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {paidByMe && (
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={includeMe}
                        onChange={(e) => setIncludeMe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>รวมตัวฉันร่วมหารด้วย</span>
                    </label>
                  )}

                  {/* Friend participants / custom shares */}
                  {(paidByMe || splitType === 'equal') && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-600">
                        {paidByMe
                          ? 'เลือกเพื่อนที่ร่วมหาร *'
                          : 'เลือกเพื่อนคนอื่นที่ร่วมหารด้วย (ถ้ามี)'}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {friends.map((friend) => {
                          const isChecked =
                            selectedFriendIds.includes(friend.id) ||
                            (!paidByMe && friend.id === effectivePayerFriendId);
                          const isLockedPayer = !paidByMe && friend.id === effectivePayerFriendId;

                          return (
                            <div
                              key={friend.id}
                              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                                isChecked
                                  ? 'border-indigo-300 bg-indigo-50/50'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-slate-800">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={isLockedPayer}
                                  onChange={() => toggleFriendSelection(friend.id)}
                                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                                />
                                <span className="truncate font-medium">
                                  {friend.name}
                                  {isLockedPayer ? ' (คนจ่าย)' : ''}
                                </span>
                              </label>

                              {paidByMe && splitType === 'custom' && isChecked && (
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  placeholder="บาท"
                                  value={customAmounts[friend.id] ?? ''}
                                  onChange={(e) =>
                                    setCustomAmounts((prev) => ({
                                      ...prev,
                                      [friend.id]: e.target.value,
                                    }))
                                  }
                                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs focus:border-indigo-500 focus:outline-none"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!paidByMe && splitType === 'custom' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        ยอดส่วนแบ่งของเราที่ต้องคืนเพื่อน (บาท) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={myShareAmount}
                        onChange={(e) => setMyShareAmount(e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none sm:max-w-xs"
                      />
                    </div>
                  )}

                  {equalSplitPreview && (
                    <div className="rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
                      ตัวอย่างการหาร: หารทั้งหมด {equalSplitPreview.participantCount} คน
                      {' • '}คนละประมาณ{' '}
                      <span className="font-bold text-indigo-700">
                        {equalSplitPreview.perPersonText}
                      </span>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        กระเป๋าเงินอ้างอิง (ไม่บังคับ)
                      </label>
                      <select
                        value={billWalletId}
                        onChange={(e) => setBillWalletId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">ไม่ระบุกระเป๋าเงิน</option>
                        {wallets.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({formatBaht(w.balance)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        หมายเหตุ (ไม่บังคับ)
                      </label>
                      <input
                        type="text"
                        value={billNote}
                        onChange={(e) => setBillNote(e.target.value)}
                        placeholder="รายละเอียดเพิ่มเติม"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetBillForm();
                        setShowBillForm(false);
                      }}
                      className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>บันทึกบิลหาร</span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* Bills List */}
          {bills.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-600">
                ยังไม่มีรายการหารบิลหอพัก
              </p>
              <p className="mt-1 text-xs text-slate-400">
                กดปุ่ม &ldquo;หารบิลใหม่&rdquo; เพื่อเริ่มหารค่าน้ำ ค่าไฟ หรือค่าอาหารกับเพื่อน
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {bills.map((bill) => (
                <article
                  key={bill.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-slate-900">{bill.title}</h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            bill.paidByMe
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {bill.paidByMe
                            ? 'ฉันจ่ายก่อน'
                            : `${bill.payerFriend?.name ?? 'เพื่อน'} จ่ายให้`}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          {bill.splitType === 'equal' ? 'หารเท่ากัน' : 'กำหนดยอดเอง'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        วันที่ {bill.billDate}
                        {bill.wallet ? ` • ${bill.wallet.name}` : ''}
                        {bill.note ? ` • ${bill.note}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-xs text-slate-400">ยอดรวมบิล</p>
                        <p className="text-lg font-bold text-slate-900">
                          {formatBaht(bill.totalAmount)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteBill(bill.id)}
                        title="ลบบิล"
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Shares */}
                  <div className="mt-3 divide-y divide-slate-100">
                    {bill.shares.map((share) => (
                      <div
                        key={share.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800">
                            {bill.paidByMe
                              ? `${share.friend.name} ต้องคืน`
                              : `เราต้องคืน ${share.friend.name}`}
                            <span className="ml-2 font-bold text-slate-900">
                              {formatBaht(share.amount)}
                            </span>
                          </p>
                          {share.friend.promptpayNumber && (
                            <p className="text-xs text-slate-400">
                              PromptPay: {share.friend.promptpayNumber}
                            </p>
                          )}
                        </div>

                        {share.isSettled ? (
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>
                                เคลียร์แล้ว
                                {share.settledWallet
                                  ? ` (${share.settledWallet.name})`
                                  : ''}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleUnsettleShare(share.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>ยกเลิกเคลียร์</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
                              <Wallet className="h-3.5 w-3.5 text-slate-400" />
                              <select
                                value={settleWalletByShare[share.id] ?? ''}
                                onChange={(e) =>
                                  setSettleWalletByShare((prev) => ({
                                    ...prev,
                                    [share.id]: e.target.value,
                                  }))
                                }
                                aria-label="เลือกกระเป๋าเงินเพื่ออัปเดตยอด"
                                className="bg-transparent text-xs text-slate-700 focus:outline-none"
                              >
                                <option value="">ไม่อัปเดตกระเป๋า</option>
                                {wallets.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => handleSettleShare(share.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>เคลียร์ยอด</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Friends Tab */
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">เพิ่มเพื่อนหอพัก</h2>
            </div>

            <form onSubmit={handleCreateFriend} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  ชื่อเพื่อน *
                </label>
                <input
                  type="text"
                  required
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="เช่น ต้น, มิ้น"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  ชื่อเล่น
                </label>
                <input
                  type="text"
                  value={friendNickname}
                  onChange={(e) => setFriendNickname(e.target.value)}
                  placeholder="ชื่อเล่น / ห้อง"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  เบอร์โทรศัพท์
                </label>
                <input
                  type="text"
                  value={friendPhone}
                  onChange={(e) => setFriendPhone(e.target.value)}
                  placeholder="08xxxxxxxx"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  หมายเลข PromptPay
                </label>
                <input
                  type="text"
                  value={friendPromptPay}
                  onChange={(e) => setFriendPromptPay(e.target.value)}
                  placeholder="เบอร์โทร หรือเลขบัตร ปชช."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  หมายเหตุ
                </label>
                <input
                  type="text"
                  value={friendNote}
                  onChange={(e) => setFriendNote(e.target.value)}
                  placeholder="เช่น อยู่ห้อง 402"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>เพิ่มเพื่อน</span>
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="text-base font-bold text-slate-900">
              รายชื่อเพื่อนทั้งหมด ({friends.length})
            </h2>

            {friends.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-slate-600">
                  ยังไม่มีรายชื่อเพื่อนหอพัก
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  เพิ่มชื่อเพื่อนและหมายเลข PromptPay ด้านซ้ายเพื่อใช้หารบิลและส่งสรุปใน LINE
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {friends.map((friend) => (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        {friend.name}
                        {friend.nickname && (
                          <span className="ml-1.5 text-xs font-normal text-slate-500">
                            ({friend.nickname})
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {friend.promptpayNumber
                          ? `PromptPay: ${friend.promptpayNumber}`
                          : 'ไม่มี PromptPay'}
                        {friend.phone ? ` • โทร: ${friend.phone}` : ''}
                        {friend.note ? ` • ${friend.note}` : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteFriend(friend.id)}
                      title="ลบรายชื่อเพื่อน"
                      className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

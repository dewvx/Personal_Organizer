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
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header + Dorm Mode Toggle */}
      <div className="glass-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5B63F6]">
            <Building2 className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-[#1D213A]">
              โหมดหอพัก (Dorm Mode)
            </h1>
            <p className="mt-0.5 text-xs text-[#7D84A3] sm:text-sm">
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
          className={`inline-flex min-h-[44px] shrink-0 items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
            dormModeEnabled
              ? 'border-[#DCE0FF] bg-[#EEF0FF] text-[#5B63F6] hover:bg-[#E2E6FF]'
              : 'border-[#E3E6F8] bg-[#F7F8FF] text-[#596080] hover:bg-[#EEF0FF]'
          } disabled:opacity-60`}
        >
          <span>{dormModeEnabled ? 'เปิดโหมดหอพักอยู่' : 'ปิดโหมดหอพักอยู่'}</span>
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition ${
              dormModeEnabled ? 'bg-[#656CF6]' : 'bg-[#CBD0E8]'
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
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50/95 text-emerald-800'
              : 'border-rose-200 bg-rose-50/95 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0">{feedback.message}</span>
        </div>
      )}

      {/* Daily Dorm Budget Hero Card */}
      <section className="hero-gradient relative overflow-hidden rounded-[28px] p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-white/20 blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">
              งบประมาณรายวัน (Daily Dorm Budget)
            </p>
            <p className="mt-1 text-sm text-white/90">วันนี้ใช้ได้อีก</p>
          </div>
          <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md">
            {statusMeta.label}
          </span>
        </div>

        <p className="relative mt-2 break-words text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-white sm:text-3xl">
          {formatBaht(dailyBudget.remainingToday)}
        </p>

        <div className="relative mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white/15 p-3.5 text-sm backdrop-blur-md sm:grid-cols-4">
          <div className="min-w-0">
            <p className="text-[11px] font-normal text-white/75">เหลืออีกในเดือนนี้</p>
            <p className="whitespace-nowrap font-medium tabular-nums text-white">
              {dailyBudget.remainingDaysInMonth} วัน
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-normal text-white/75">โควตาเฉลี่ยต่อวัน</p>
            <p className="whitespace-nowrap font-medium tabular-nums text-white">
              {formatBaht(dailyBudget.dailyQuota)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-normal text-white/75">ใช้จ่ายแล้ววันนี้</p>
            <p className="whitespace-nowrap font-medium tabular-nums text-[#FFE1DA]">
              {formatBaht(spentToday)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-normal text-white/75">ยอดเงินรวมทุกกระเป๋า</p>
            <p className="whitespace-nowrap font-medium tabular-nums text-white">
              {formatBaht(availableBalance)}
            </p>
          </div>
        </div>
      </section>

      {/* Pill Tab Switcher */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/90 bg-white/80 p-1.5 shadow-sm backdrop-blur-xl sm:inline-flex sm:grid-cols-none">
        <button
          type="button"
          onClick={() => setActiveTab('bills')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'bills'
              ? 'hero-gradient shadow-sm'
              : 'text-[#596080] hover:bg-[#F4F5FF]'
          }`}
        >
          <Receipt className="h-4 w-4 shrink-0" />
          <span className="truncate">หารบิล &amp; ยอดค้าง</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('friends')}
          className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
            activeTab === 'friends'
              ? 'hero-gradient shadow-sm'
              : 'text-[#596080] hover:bg-[#F4F5FF]'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" />
          <span className="truncate">เพื่อนหอพัก ({friends.length})</span>
        </button>
      </div>

      {activeTab === 'bills' ? (
        <div className="space-y-5">
          {/* Debt Summary + Copy LINE */}
          <div className="grid gap-3.5 lg:grid-cols-3">
            <div className="glass-card min-w-0 p-5">
              <p className="text-xs font-normal text-[#7D84A3]">เพื่อนค้างคืนเรา (ค้างรับ)</p>
              <p className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums text-emerald-600 sm:text-2xl">
                {formatBaht(debtSummary.owedToMeTotal)}
              </p>
              <p className="mt-1 text-xs font-normal text-[#949AB8]">รวมยอดที่เพื่อนยังไม่ได้โอนคืน</p>
            </div>

            <div className="glass-card min-w-0 p-5">
              <p className="text-xs font-normal text-[#7D84A3]">เราค้างเพื่อน (ค้างจ่าย)</p>
              <p className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums text-rose-500 sm:text-2xl">
                {formatBaht(debtSummary.iOweTotal)}
              </p>
              <p className="mt-1 text-xs font-normal text-[#949AB8]">รวมยอดที่เราต้องโอนคืนเพื่อน</p>
            </div>

            <div className="glass-card flex flex-col justify-between p-5">
              <div>
                <p className="text-xs font-medium text-[#7D84A3]">ส่งสรุปทวงยอดทาง LINE</p>
                <p className="mt-1 text-xs text-[#596080]">
                  คัดลอกรายการค้างสุทธิรายคนพร้อมหมายเลข PromptPay
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyLineSummary}
                className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(16,185,129,0.28)] transition hover:bg-emerald-600 active:scale-[0.98]"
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
            <section className="glass-card p-5">
              <h2 className="text-sm font-semibold text-[#1D213A]">สรุปยอดค้างสุทธิรายคน</h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {debtSummary.byFriend.map((item) => {
                  const isOwedToMe = item.netAmount > 0;
                  return (
                    <div
                      key={item.friendId}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-[#ECEFFE] bg-[#F7F8FF] px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1D213A]">
                          {item.friendName}
                        </p>
                        <p className="truncate text-xs text-[#7D84A3]">
                          {item.promptpayNumber
                            ? `PromptPay: ${item.promptpayNumber}`
                            : 'ยังไม่ระบุ PromptPay'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={`whitespace-nowrap text-sm font-semibold tabular-nums ${
                            isOwedToMe ? 'text-emerald-600' : 'text-rose-500'
                          }`}
                        >
                          {isOwedToMe ? '+' : '-'}
                          {formatBaht(Math.abs(item.netAmount))}
                        </p>
                        <p className="text-[11px] text-[#949AB8]">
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#1D213A]">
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
              className="btn-primary inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-sm font-semibold"
            >
              <Plus className="h-4 w-4" />
              <span>{showBillForm ? 'ปิดฟอร์มหารบิล' : 'หารบิลใหม่'}</span>
            </button>
          </div>

          {showBillForm && (
            <section className="glass-card p-5 ring-2 ring-[#DCE0FF] sm:p-6">
              {friends.length === 0 ? (
                <div className="space-y-3 text-center">
                  <p className="text-sm font-medium text-[#596080]">
                    กรุณาเพิ่มรายชื่อเพื่อนหอพักก่อนสร้างบิลหารร่วมกัน
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="btn-primary inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-sm font-semibold"
                  >
                    <UserPlus className="h-4 w-4" />
                    <span>ไปเพิ่มเพื่อนหอพัก</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateBill} className="space-y-4">
                  <h3 className="text-base font-semibold text-[#1D213A]">สร้างบิลหารใหม่</h3>

                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <div className="min-w-0 sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        ชื่อบิล / รายการ *
                      </label>
                      <input
                        type="text"
                        required
                        value={billTitle}
                        onChange={(e) => setBillTitle(e.target.value)}
                        placeholder="เช่น ค่าไฟเดือนนี้, หมูกระทะหน้าหอ"
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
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
                        className="soft-input w-full px-3.5 py-2.5 text-base tabular-nums sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        ใครเป็นคนจ่าย
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EEF0FF] p-1">
                        <button
                          type="button"
                          onClick={() => setPaidByMe(true)}
                          className={`min-h-[36px] rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                            paidByMe
                              ? 'bg-white text-[#5B63F6] shadow-sm'
                              : 'text-[#6B7294] hover:text-[#1D213A]'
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
                          className={`min-h-[36px] rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                            !paidByMe
                              ? 'bg-white text-[#5B63F6] shadow-sm'
                              : 'text-[#6B7294] hover:text-[#1D213A]'
                          }`}
                        >
                          เพื่อนจ่ายให้
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        รูปแบบการหาร
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#EEF0FF] p-1">
                        <button
                          type="button"
                          onClick={() => setSplitType('equal')}
                          className={`min-h-[36px] rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                            splitType === 'equal'
                              ? 'bg-white text-[#5B63F6] shadow-sm'
                              : 'text-[#6B7294] hover:text-[#1D213A]'
                          }`}
                        >
                          หารเท่ากัน
                        </button>
                        <button
                          type="button"
                          onClick={() => setSplitType('custom')}
                          className={`min-h-[36px] rounded-xl px-2 py-1.5 text-xs font-semibold transition ${
                            splitType === 'custom'
                              ? 'bg-white text-[#5B63F6] shadow-sm'
                              : 'text-[#6B7294] hover:text-[#1D213A]'
                          }`}
                        >
                          กำหนดยอดเอง
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        วันที่บิล
                      </label>
                      <input
                        type="date"
                        value={billDate}
                        onChange={(e) => setBillDate(e.target.value)}
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  {!paidByMe && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        เพื่อนที่เป็นคนจ่ายบิล *
                      </label>
                      <select
                        value={effectivePayerFriendId}
                        onChange={(e) => setPayerFriendId(e.target.value)}
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:max-w-xs sm:text-sm"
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
                    <label className="inline-flex items-center gap-2 text-sm text-[#596080]">
                      <input
                        type="checkbox"
                        checked={includeMe}
                        onChange={(e) => setIncludeMe(e.target.checked)}
                        className="h-4 w-4 rounded border-[#C8CEFF] text-[#656CF6] focus:ring-[#7B6EF6]"
                      />
                      <span>รวมตัวฉันร่วมหารด้วย</span>
                    </label>
                  )}

                  {/* Friend participants / custom shares */}
                  {(paidByMe || splitType === 'equal') && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-[#596080]">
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
                              className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 transition ${
                                isChecked
                                  ? 'border-[#C5CAFF] bg-[#EEF0FF]/70'
                                  : 'border-[#E6E9FA] bg-[#F7F8FF]'
                              }`}
                            >
                              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-[#1D213A]">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  disabled={isLockedPayer}
                                  onChange={() => toggleFriendSelection(friend.id)}
                                  className="h-4 w-4 rounded border-[#C8CEFF] text-[#656CF6]"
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
                                  className="soft-input w-24 bg-white px-2.5 py-1 text-right text-base sm:text-xs"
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
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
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
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:max-w-xs sm:text-sm"
                      />
                    </div>
                  )}

                  {equalSplitPreview && (
                    <div className="rounded-2xl bg-[#EEF0FF] px-4 py-2.5 text-xs text-[#4C54C7]">
                      ตัวอย่างการหาร: หารทั้งหมด {equalSplitPreview.participantCount} คน
                      {' • '}คนละประมาณ{' '}
                      <span className="font-medium tabular-nums">
                        {equalSplitPreview.perPersonText}
                      </span>
                    </div>
                  )}

                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        กระเป๋าเงินอ้างอิง (ไม่บังคับ)
                      </label>
                      <select
                        value={billWalletId}
                        onChange={(e) => setBillWalletId(e.target.value)}
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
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
                      <label className="mb-1 block text-xs font-medium text-[#596080]">
                        หมายเหตุ (ไม่บังคับ)
                      </label>
                      <input
                        type="text"
                        value={billNote}
                        onChange={(e) => setBillNote(e.target.value)}
                        placeholder="รายละเอียดเพิ่มเติม"
                        className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetBillForm();
                        setShowBillForm(false);
                      }}
                      className="min-h-[44px] rounded-2xl border border-[#E3E6F8] bg-white px-4 py-2 text-sm font-semibold text-[#596080] hover:bg-[#F4F5FF]"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="btn-primary inline-flex min-h-[44px] items-center gap-2 px-5 py-2 text-sm font-semibold"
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
            <div className="glass-card border-2 border-dashed border-[#D8DDF4] px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#1D213A]">
                ยังไม่มีรายการหารบิลหอพัก
              </p>
              <p className="mt-1 text-xs text-[#7D84A3]">
                กดปุ่ม &ldquo;หารบิลใหม่&rdquo; เพื่อเริ่มหารค่าน้ำ ค่าไฟ หรือค่าอาหารกับเพื่อน
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {bills.map((bill) => (
                <article
                  key={bill.id}
                  className="glass-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEFFE] pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-[15px] font-medium text-[#1D213A]">{bill.title}</h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                            bill.paidByMe
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {bill.paidByMe
                            ? 'ฉันจ่ายก่อน'
                            : `${bill.payerFriend?.name ?? 'เพื่อน'} จ่ายให้`}
                        </span>
                        <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[10px] font-medium text-[#596080]">
                          {bill.splitType === 'equal' ? 'หารเท่ากัน' : 'กำหนดยอดเอง'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-normal text-[#7D84A3]">
                        วันที่ {bill.billDate}
                        {bill.wallet ? ` • ${bill.wallet.name}` : ''}
                        {bill.note ? ` • ${bill.note}` : ''}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="text-[10px] text-[#949AB8]">ยอดรวมบิล</p>
                        <p className="whitespace-nowrap text-lg font-semibold tabular-nums text-[#1D213A]">
                          {formatBaht(bill.totalAmount)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeleteBill(bill.id)}
                        title="ลบบิล"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#949AB8] transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Shares */}
                  <div className="mt-3 divide-y divide-[#ECEFFE]">
                    {bill.shares.map((share) => (
                      <div
                        key={share.id}
                        className="flex flex-wrap items-center justify-between gap-2.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#596080]">
                            {bill.paidByMe
                              ? `${share.friend.name} ต้องคืน`
                              : `เราต้องคืน ${share.friend.name}`}
                            <span className="ml-2 whitespace-nowrap font-semibold tabular-nums text-[#1D213A]">
                              {formatBaht(share.amount)}
                            </span>
                          </p>
                          {share.friend.promptpayNumber && (
                            <p className="text-xs text-[#949AB8]">
                              PromptPay: {share.friend.promptpayNumber}
                            </p>
                          )}
                        </div>

                        {share.isSettled ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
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
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-[#E3E6F8] bg-white px-3 py-1 text-xs font-medium text-[#596080] hover:bg-[#F4F5FF] disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>ยกเลิกเคลียร์</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                            <div className="flex min-w-0 flex-1 items-center gap-1 rounded-full border border-[#E3E6F8] bg-[#F7F8FF] px-3 py-1.5 sm:flex-initial">
                              <Wallet className="h-3.5 w-3.5 shrink-0 text-[#7D84A3]" />
                              <select
                                value={settleWalletByShare[share.id] ?? ''}
                                onChange={(e) =>
                                  setSettleWalletByShare((prev) => ({
                                    ...prev,
                                    [share.id]: e.target.value,
                                  }))
                                }
                                aria-label="เลือกกระเป๋าเงินเพื่ออัปเดตยอด"
                                className="w-full min-w-0 bg-transparent text-xs text-[#1D213A] focus:outline-none"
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
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-600 disabled:opacity-50"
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
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="glass-card min-w-0 p-5 lg:col-span-1">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EEF0FF] text-[#5B63F6]">
                <UserPlus className="h-4 w-4" />
              </div>
              <h2 className="text-base font-semibold text-[#1D213A]">เพิ่มเพื่อนหอพัก</h2>
            </div>

            <form onSubmit={handleCreateFriend} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#596080]">
                  ชื่อเพื่อน *
                </label>
                <input
                  type="text"
                  required
                  value={friendName}
                  onChange={(e) => setFriendName(e.target.value)}
                  placeholder="เช่น ต้น, มิ้น"
                  className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#596080]">
                  ชื่อเล่น
                </label>
                <input
                  type="text"
                  value={friendNickname}
                  onChange={(e) => setFriendNickname(e.target.value)}
                  placeholder="ชื่อเล่น / ห้อง"
                  className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#596080]">
                  เบอร์โทรศัพท์
                </label>
                <input
                  type="text"
                  value={friendPhone}
                  onChange={(e) => setFriendPhone(e.target.value)}
                  placeholder="08xxxxxxxx"
                  className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#596080]">
                  หมายเลข PromptPay
                </label>
                <input
                  type="text"
                  value={friendPromptPay}
                  onChange={(e) => setFriendPromptPay(e.target.value)}
                  placeholder="เบอร์โทร หรือเลขบัตร ปชช."
                  className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#596080]">
                  หมายเหตุ
                </label>
                <input
                  type="text"
                  value={friendNote}
                  onChange={(e) => setFriendNote(e.target.value)}
                  placeholder="เช่น อยู่ห้อง 402"
                  className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="btn-primary inline-flex min-h-[46px] w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold"
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>เพิ่มเพื่อน</span>
              </button>
            </form>
          </section>

          <section className="glass-card min-w-0 p-5 lg:col-span-2">
            <h2 className="text-base font-semibold text-[#1D213A]">
              รายชื่อเพื่อนทั้งหมด ({friends.length})
            </h2>

            {friends.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-[#1D213A]">
                  ยังไม่มีรายชื่อเพื่อนหอพัก
                </p>
                <p className="mt-1 text-xs text-[#7D84A3]">
                  เพิ่มชื่อเพื่อนและหมายเลข PromptPay ด้านซ้ายเพื่อใช้หารบิลและส่งสรุปใน LINE
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#ECEFFE]">
                {friends.map((friend) => (
                  <div
                    key={friend.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1D213A]">
                        {friend.name}
                        {friend.nickname && (
                          <span className="ml-1.5 text-xs font-normal text-[#7D84A3]">
                            ({friend.nickname})
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#7D84A3]">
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
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#949AB8] transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-50"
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

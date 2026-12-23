'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ListTodo,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  createEntry,
  deleteEntry,
  toggleEntryItem,
  toggleEntryStatus,
} from '@/actions/entryActions';
import { summarizeEntryItems } from '@/lib/entry-math';
import { formatBaht } from '@/lib/format';

export type EntryPriority = 'low' | 'medium' | 'high' | 'urgent';
export type EntryStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface SerializedEntryItem {
  id: string;
  title: string;
  amount: number;
  quantity: number;
  isCompleted: boolean;
  sortOrder: number;
}

export interface SerializedEntry {
  id: string;
  title: string;
  description: string | null;
  entryDate: string;
  dueDate: string | null;
  status: EntryStatus;
  priority: EntryPriority;
  amount: number | null;
  tags: string[];
  createdAt: string;
  category: { id: string; name: string; color: string } | null;
  items: SerializedEntryItem[];
}

export interface EntryCategoryOption {
  id: string;
  name: string;
  color: string;
}

interface EntriesClientProps {
  entries: SerializedEntry[];
  categories: EntryCategoryOption[];
}

type FilterTab = 'all' | 'pending' | 'completed';

interface SubItemDraft {
  key: string;
  title: string;
  amount: string;
  quantity: string;
}

type FeedbackState = {
  type: 'success' | 'error';
  message: string;
} | null;

const PRIORITY_META: Record<
  EntryPriority,
  { label: string; badgeClass: string }
> = {
  low: {
    label: 'ต่ำ',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  medium: {
    label: 'ปกติ',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  high: {
    label: 'สูง',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  urgent: {
    label: 'ด่วน',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

function makeDraftKey(): string {
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function EntriesClient({ entries, categories }: EntriesClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [filter, setFilter] = useState<FilterTab>('all');
  const [isFormOpen, setIsFormOpen] = useState<boolean>(entries.length === 0);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);

  // Quick-add form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<EntryPriority>('medium');
  const [categoryId, setCategoryId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [subItems, setSubItems] = useState<SubItemDraft[]>([]);

  const completedEntries = entries.filter((e) => e.status === 'completed');
  const pendingEntries = entries.filter(
    (e) => e.status === 'pending' || e.status === 'in_progress'
  );

  const visibleEntries =
    filter === 'all'
      ? entries
      : filter === 'completed'
        ? completedEntries
        : pendingEntries;

  const draftSummary = summarizeEntryItems(
    subItems.map((item) => ({
      amount: Number(item.amount) || 0,
      quantity: Math.max(1, Math.round(Number(item.quantity) || 1)),
      isCompleted: false,
    }))
  );

  function addSubItemRow() {
    setSubItems((prev) => [
      ...prev,
      { key: makeDraftKey(), title: '', amount: '', quantity: '1' },
    ]);
  }

  function updateSubItemRow(
    key: string,
    field: keyof Omit<SubItemDraft, 'key'>,
    value: string
  ) {
    setSubItems((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row))
    );
  }

  function removeSubItemRow(key: string) {
    setSubItems((prev) => prev.filter((row) => row.key !== key));
  }

  function resetForm() {
    setTitle('');
    setDescription('');
    setPriority('medium');
    setCategoryId('');
    setDueDate('');
    setAmountInput('');
    setSubItems([]);
  }

  function handleCreateEntry(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFeedback({ type: 'error', message: 'กรุณาระบุชื่อรายการ' });
      return;
    }

    const parsedItems: Array<{ title: string; amount: number; quantity: number }> =
      [];
    for (const row of subItems) {
      const rowTitle = row.title.trim();
      if (!rowTitle) {
        setFeedback({
          type: 'error',
          message: 'กรุณาระบุชื่อรายการย่อยให้ครบถ้วน หรือลบแถวที่ว่างออก',
        });
        return;
      }
      const parsedAmount = row.amount.trim() === '' ? 0 : Number(row.amount);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
        setFeedback({
          type: 'error',
          message: `จำนวนเงินของ "${rowTitle}" ไม่ถูกต้อง`,
        });
        return;
      }
      const parsedQty = row.quantity.trim() === '' ? 1 : Number(row.quantity);
      if (!Number.isInteger(parsedQty) || parsedQty < 1) {
        setFeedback({
          type: 'error',
          message: `จำนวนชิ้นของ "${rowTitle}" ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป`,
        });
        return;
      }
      parsedItems.push({
        title: rowTitle,
        amount: parsedAmount,
        quantity: parsedQty,
      });
    }

    let directAmount: number | null = null;
    if (parsedItems.length === 0 && amountInput.trim() !== '') {
      const n = Number(amountInput);
      if (!Number.isFinite(n) || n < 0) {
        setFeedback({ type: 'error', message: 'จำนวนเงินไม่ถูกต้อง' });
        return;
      }
      directAmount = n;
    }

    setBusyKey('create');
    startTransition(async () => {
      const res = await createEntry({
        title: trimmedTitle,
        description: description.trim() || null,
        priority,
        categoryId: categoryId || null,
        dueDate: dueDate || null,
        amount: directAmount,
        items: parsedItems.length > 0 ? parsedItems : undefined,
      });

      setBusyKey(null);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }

      resetForm();
      setIsFormOpen(false);
      setFeedback({ type: 'success', message: 'เพิ่มรายการเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  function handleToggleEntry(entryId: string) {
    setFeedback(null);
    setBusyKey(`entry:${entryId}`);
    startTransition(async () => {
      const res = await toggleEntryStatus(entryId);
      setBusyKey(null);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      router.refresh();
    });
  }

  function handleToggleItem(itemId: string) {
    setFeedback(null);
    setBusyKey(`item:${itemId}`);
    startTransition(async () => {
      const res = await toggleEntryItem(itemId);
      setBusyKey(null);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      router.refresh();
    });
  }

  function handleDeleteEntry(entryId: string) {
    if (!window.confirm('ต้องการลบรายการนี้หรือไม่?')) return;
    setFeedback(null);
    setBusyKey(`delete:${entryId}`);
    startTransition(async () => {
      const res = await deleteEntry(entryId);
      setBusyKey(null);
      if (!res.ok) {
        setFeedback({ type: 'error', message: res.error });
        return;
      }
      setFeedback({ type: 'success', message: 'ลบรายการเรียบร้อยแล้ว' });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight text-[#1D213A] sm:text-2xl">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5B63F6]">
              <ListTodo className="h-5 w-5" />
            </span>
            <span className="truncate">รายการ &amp; เช็กลิสต์</span>
          </h1>
          <p className="mt-1 text-xs text-[#7D84A3] sm:text-sm">
            จัดการรายการสิ่งที่ต้องทำ รายการซื้อของพร้อมยอดเงินย่อย และรายการที่บันทึกจากสแกนบิล AI
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsFormOpen((prev) => !prev)}
          className="btn-primary inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium"
        >
          {isFormOpen ? (
            <>
              <ChevronUp className="h-4 w-4" />
              <span>ซ่อนฟอร์มเพิ่มรายการ</span>
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" />
              <span>เพิ่มรายการใหม่</span>
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50/95 text-rose-700'
              : 'border-emerald-200 bg-emerald-50/95 text-emerald-700'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span className="min-w-0">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="shrink-0 rounded-full p-1.5 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick Add Entry Form */}
      {isFormOpen && (
        <form
          onSubmit={handleCreateEntry}
          className="glass-card space-y-4 p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#1D213A]">
              สร้างรายการ / เช็กลิสต์ใหม่
            </h2>
            {subItems.length > 0 && (
              <span className="rounded-full bg-[#EEF0FF] px-3 py-1 text-xs font-semibold tabular-nums text-[#5B63F6]">
                รวมยอดรายการย่อย: {formatBaht(draftSummary.totalAmount)}
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                ชื่อรายการ <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น ซื้อของเข้าหอ, จ่ายค่าน้ำค่าไฟ, เตรียมเอกสาร..."
                maxLength={255}
                disabled={isPending}
                className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
                required
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                รายละเอียดเพิ่มเติม (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="โน้ตช่วยจำหรือสถานที่..."
                maxLength={1000}
                disabled={isPending}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                ความสำคัญ
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as EntryPriority)}
                disabled={isPending}
                className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
              >
                <option value="low">ต่ำ</option>
                <option value="medium">ปกติ</option>
                <option value="high">สูง</option>
                <option value="urgent">ด่วน</option>
              </select>
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                หมวดหมู่
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={isPending}
                className="soft-input w-full px-3.5 py-2.5 text-base sm:text-sm"
              >
                <option value="">ไม่ระบุหมวดหมู่</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                วันครบกำหนด
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={isPending}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block text-xs font-medium text-[#596080]">
                ยอดเงินโดยตรง (บาท)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={
                  subItems.length > 0
                    ? String(draftSummary.totalAmount)
                    : amountInput
                }
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={
                  subItems.length > 0
                    ? 'คำนวณจากรายการย่อยอัตโนมัติ'
                    : '0.00 (ไม่บังคับ)'
                }
                disabled={isPending || subItems.length > 0}
                className="soft-input w-full px-3.5 py-2.5 text-base disabled:cursor-not-allowed disabled:bg-[#EEF0FF]/70 disabled:text-[#7D84A3] sm:text-sm"
              />
              {subItems.length > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                  คำนวณจากผลรวมรายการย่อยอัตโนมัติ
                </p>
              )}
            </div>
          </div>

          {/* Dynamic Sub-items Builder */}
          <div className="space-y-3 rounded-2xl border border-[#E6E9FA] bg-[#F7F8FF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#596080]">
                รายการย่อย (Sub-items) — {subItems.length} รายการ
              </span>
              <button
                type="button"
                onClick={addSubItemRow}
                disabled={isPending}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#DCE0FF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#5B63F6] shadow-sm transition hover:bg-[#EEF0FF]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>เพิ่มรายการย่อย</span>
              </button>
            </div>

            {subItems.length === 0 ? (
              <p className="text-xs text-[#7D84A3]">
                ยังไม่มีรายการย่อย สามารถกด &ldquo;+ เพิ่มรายการย่อย&rdquo; เพื่อแตกเป็นเช็กลิสต์และรวมยอดเงินอัตโนมัติ
              </p>
            ) : (
              <div className="space-y-2">
                {subItems.map((row, idx) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-12 items-center gap-2"
                  >
                    <input
                      type="text"
                      value={row.title}
                      onChange={(e) =>
                        updateSubItemRow(row.key, 'title', e.target.value)
                      }
                      placeholder={`รายการย่อยที่ ${idx + 1}`}
                      maxLength={255}
                      disabled={isPending}
                      className="soft-input col-span-12 min-w-0 bg-white px-3 py-2 text-base sm:col-span-6 sm:text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={row.quantity}
                      onChange={(e) =>
                        updateSubItemRow(row.key, 'quantity', e.target.value)
                      }
                      placeholder="จำนวน"
                      aria-label="จำนวนชิ้น"
                      disabled={isPending}
                      className="soft-input col-span-5 min-w-0 bg-white px-2.5 py-2 text-base sm:col-span-2 sm:text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={row.amount}
                      onChange={(e) =>
                        updateSubItemRow(row.key, 'amount', e.target.value)
                      }
                      placeholder="ยอดเงิน (฿)"
                      aria-label="ยอดเงินรายการย่อย"
                      disabled={isPending}
                      className="soft-input col-span-5 min-w-0 bg-white px-2.5 py-2 text-base sm:col-span-3 sm:text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => removeSubItemRow(row.key)}
                      disabled={isPending}
                      aria-label="ลบรายการย่อย"
                      className="col-span-2 flex min-h-[40px] items-center justify-center rounded-xl text-[#949AB8] transition hover:bg-rose-50 hover:text-rose-500 sm:col-span-1"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setIsFormOpen(false);
              }}
              disabled={isPending}
              className="min-h-[44px] rounded-2xl border border-[#E3E6F8] bg-white px-4 py-2 text-sm font-semibold text-[#596080] hover:bg-[#F4F5FF]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="btn-primary inline-flex min-h-[44px] items-center gap-2 px-5 py-2 text-sm font-semibold"
            >
              {busyKey === 'create' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>บันทึกรายการ</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
        {(
          [
            { key: 'all', label: 'ทั้งหมด', count: entries.length },
            {
              key: 'pending',
              label: 'รอดำเนินการ',
              count: pendingEntries.length,
            },
            {
              key: 'completed',
              label: 'เสร็จแล้ว',
              count: completedEntries.length,
            },
          ] as const
        ).map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition active:scale-95 sm:text-sm ${
                active
                  ? 'hero-gradient shadow-md'
                  : 'glass-row text-[#596080] hover:bg-white'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
                  active
                    ? 'bg-white/25 text-white'
                    : 'bg-[#EEF0FF] text-[#5B63F6]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Checklist Cards */}
      {visibleEntries.length === 0 ? (
        <div className="glass-card border-2 border-dashed border-[#D8DDF4] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EEF0FF] text-[#656CF6]">
            <ListTodo className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#1D213A]">
            {entries.length === 0
              ? 'ยังไม่มีรายการหรือเช็กลิสต์'
              : 'ไม่มีรายการในหมวดตัวกรองนี้'}
          </p>
          <p className="mt-1 text-xs text-[#7D84A3]">
            {entries.length === 0
              ? 'กด "+ เพิ่มรายการใหม่" เพื่อเริ่มสร้างเช็กลิสต์ หรือสแกนบิลผ่าน AI พร้อมบันทึกรายการย่อย'
              : 'ลองสลับแท็บตัวกรองด้านบนเพื่อดูรายการอื่น'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleEntries.map((entry) => {
            const isCompleted = entry.status === 'completed';
            const isAiSlip = entry.tags.includes('ai-slip');
            const hasSubItems = entry.items.length > 0;
            const summary = summarizeEntryItems(entry.items);
            const displayAmount = hasSubItems
              ? (entry.amount ?? summary.totalAmount)
              : entry.amount;
            const priorityMeta = PRIORITY_META[entry.priority];
            const isEntryBusy = busyKey === `entry:${entry.id}`;
            const isDeleteBusy = busyKey === `delete:${entry.id}`;

            return (
              <article
                key={entry.id}
                className={`rounded-[22px] border p-4 shadow-[0_6px_20px_rgba(99,107,255,0.07)] transition sm:p-5 ${
                  isCompleted
                    ? 'border-white/70 bg-white/65'
                    : 'border-white/95 bg-white/90'
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleEntry(entry.id)}
                      disabled={isPending}
                      aria-label={
                        isCompleted
                          ? 'ทำเครื่องหมายว่ารอดำเนินการ'
                          : 'ทำเครื่องหมายว่าเสร็จแล้ว'
                      }
                      className="-ml-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#B4B9D6] transition hover:bg-[#EEF0FF] hover:text-[#5B63F6] disabled:opacity-50"
                    >
                      {isEntryBusy ? (
                        <Loader2 className="h-6 w-6 animate-spin text-[#5B63F6]" />
                      ) : isCompleted ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-[#616BFF] to-[#946BFF] text-white shadow-sm">
                          <CheckCircle2 className="h-4 w-4" />
                        </span>
                      ) : (
                        <Circle className="h-6 w-6 stroke-[1.75]" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3
                          className={`text-[15px] font-medium ${
                            isCompleted
                              ? 'text-[#949AB8] line-through'
                              : 'text-[#1D213A]'
                          }`}
                        >
                          {entry.title}
                        </h3>

                        {isAiSlip && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[10px] font-medium text-[#5B63F6]">
                            <Sparkles className="h-3 w-3" />
                            <span>AI Slip</span>
                          </span>
                        )}

                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${priorityMeta.badgeClass}`}
                        >
                          {priorityMeta.label}
                        </span>

                        {entry.category && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E9FA] bg-[#F7F8FF] px-2.5 py-0.5 text-[10px] font-medium text-[#596080]">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: entry.category.color }}
                            />
                            <span>{entry.category.name}</span>
                          </span>
                        )}
                      </div>

                      {entry.description && (
                        <p className="mt-1 text-sm text-[#596080]">
                          {entry.description}
                        </p>
                      )}

                      <div className="mt-1.5 flex flex-wrap items-center gap-2.5 text-xs text-[#7D84A3]">
                        <span>วันที่: {entry.entryDate}</span>
                        {entry.dueDate && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>ครบกำหนด: {entry.dueDate}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {displayAmount !== null && (
                      <span className="whitespace-nowrap rounded-full bg-[#EEF0FF] px-3 py-1 text-xs font-medium tabular-nums text-[#4C54C7] sm:text-sm">
                        {formatBaht(displayAmount)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry.id)}
                      disabled={isPending}
                      aria-label="ลบรายการ"
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[#949AB8] transition hover:bg-rose-50 hover:text-rose-500 disabled:opacity-50"
                    >
                      {isDeleteBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress & Sub-items */}
                {hasSubItems && (
                  <div className="mt-4 space-y-3 border-t border-[#ECEFFE] pt-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-medium text-[#596080]">
                        <span>
                          ความคืบหน้ารายการย่อย ({summary.completedCount}/
                          {summary.totalCount})
                        </span>
                        <span className="font-medium tabular-nums text-[#5B63F6]">
                          {summary.progressPercent}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EEF0FF]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            summary.progressPercent === 100
                              ? 'bg-emerald-500'
                              : 'bg-gradient-to-r from-[#5E6BFF] to-[#9C6BFF]'
                          }`}
                          style={{ width: `${summary.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    <ul className="space-y-1.5">
                      {entry.items.map((item) => {
                        const isItemBusy = busyKey === `item:${item.id}`;
                        return (
                          <li key={item.id}>
                            <label
                              className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3.5 py-2 text-sm transition ${
                                item.isCompleted
                                  ? 'border-emerald-100 bg-emerald-50/60 text-[#7D84A3]'
                                  : 'border-[#ECEFFE] bg-[#F7F8FF] text-[#1D213A] hover:bg-[#EEF0FF]/70'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                {isItemBusy ? (
                                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#5B63F6]" />
                                ) : (
                                  <input
                                    type="checkbox"
                                    checked={item.isCompleted}
                                    onChange={() => handleToggleItem(item.id)}
                                    disabled={isPending}
                                    className="h-4 w-4 rounded border-[#C8CEFF] text-[#656CF6] focus:ring-[#7B6EF6]"
                                  />
                                )}
                                <span
                                  className={`truncate ${
                                    item.isCompleted ? 'line-through' : ''
                                  }`}
                                >
                                  {item.title}
                                </span>
                                {item.quantity > 1 && (
                                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#596080]">
                                    ×{item.quantity}
                                  </span>
                                )}
                              </span>

                              {item.amount > 0 && (
                                <span className="shrink-0 text-xs font-medium tabular-nums text-[#4C54C7]">
                                  {formatBaht(item.amount)}
                                </span>
                              )}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

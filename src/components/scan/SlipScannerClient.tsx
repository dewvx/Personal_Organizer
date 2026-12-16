'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  Upload,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import type { SlipExtraction, SlipItem } from '@/lib/ai';
import { saveScannedTransaction } from '@/actions/transactionActions';

interface CategoryOption {
  id: string;
  name: string;
  color: string;
  type: string;
}

interface WalletOption {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface DuplicateWarning {
  id: string;
  merchant: string | null;
  amount: number;
  transactionDate: string;
}

async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      try {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const compressed = new File([blob], 'slip.jpg', { type: 'image/jpeg' });
            resolve(compressed);
          },
          'image/jpeg',
          0.85
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

export function SlipScannerClient({
  categories,
  wallets,
}: {
  categories: CategoryOption[];
  wallets: WalletOption[];
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedTxId, setSavedTxId] = useState<string | null>(null);

  const [extraction, setExtraction] = useState<SlipExtraction | null>(null);
  const [receiptHash, setReceiptHash] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<DuplicateWarning | null>(null);

  // Editable form state
  const [transactionType, setTransactionType] = useState<'expense' | 'income'>('expense');
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [categoryId, setCategoryId] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [referenceCode, setReferenceCode] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState<SlipItem[]>([]);
  const [alsoCreateEntry, setAlsoCreateEntry] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function processFile(rawFile: File) {
    setError(null);
    setSavedTxId(null);
    setDuplicateWarning(null);
    setExtraction(null);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    const localUrl = URL.createObjectURL(rawFile);
    setPreviewUrl(localUrl);
    setScanning(true);

    try {
      const compressed = await compressImageForUpload(rawFile);
      const formData = new FormData();
      formData.append('file', compressed);

      const res = await fetch('/api/ai/scan-slip', {
        method: 'POST',
        body: formData,
      });

      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'ไม่สามารถอ่านสลิปได้');
        setScanning(false);
        return;
      }

      const ext = payload.extraction as SlipExtraction;
      setExtraction(ext);
      setReceiptHash(payload.receiptHash ?? null);
      setDuplicateWarning(payload.duplicateWarning ?? null);

      setTransactionType(ext.transactionType);
      setMerchant(ext.merchantOrRecipient || '');
      setAmount(ext.totalAmount ? String(ext.totalAmount) : '');
      setTransactionDate(ext.transactionDate || new Date().toISOString().slice(0, 10));
      setCategoryId(ext.suggestedCategoryId || '');
      setWalletId(ext.suggestedWalletId || wallets[0]?.id || '');
      setReferenceCode(ext.referenceCode || '');
      setNote(ext.reason || '');
      setItems(ext.items || []);
      setAlsoCreateEntry((ext.items?.length ?? 0) > 0);
    } catch {
      setError('เกิดข้อผิดพลาดระหว่างส่งรูปให้ AI วิเคราะห์');
    } finally {
      setScanning(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('กรุณากรอกยอดเงินที่มากกว่า 0');
      setSaving(false);
      return;
    }

    const res = await saveScannedTransaction({
      type: transactionType,
      amount: parsedAmount,
      walletId,
      categoryId: categoryId || null,
      merchant: merchant.trim(),
      note: note.trim() || null,
      transactionDate,
      referenceCode: referenceCode.trim() || null,
      receiptHash,
      items,
      alsoCreateEntry,
    });

    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }

    setSavedTxId(res.transactionId);
  }

  function resetAll() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setExtraction(null);
    setReceiptHash(null);
    setDuplicateWarning(null);
    setSavedTxId(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  const confidenceBadge =
    extraction?.confidence === 'high'
      ? 'bg-emerald-100 text-emerald-700'
      : extraction?.confidence === 'medium'
        ? 'bg-amber-100 text-amber-700'
        : 'bg-rose-100 text-rose-700';

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Upload & Image Preview */}
      <div className="space-y-4 lg:col-span-5">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {previewUrl ? (
            <div className="w-full space-y-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Slip preview"
                className="mx-auto max-h-96 rounded-xl object-contain shadow-sm"
              />
              <p className="text-xs font-medium text-indigo-600">
                คลิกหรือลากรูปใหม่มาวางเพื่อสแกนอีกครั้ง
              </p>
            </div>
          ) : (
            <div className="py-10">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Upload className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800">
                เลือกรูปสลิปโอนเงิน หรือใบเสร็จ
              </p>
              <p className="mt-1 text-xs text-slate-500">
                ลากมาวาง หรือคลิกเลือกไฟล์ (JPEG, PNG, WebP • ย่อขนาดอัตโนมัติ)
              </p>
            </div>
          )}
        </div>

        {scanning && (
          <div className="flex items-center gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-800">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
            <div>
              <p className="font-semibold">Gemini AI กำลังอ่านข้อมูลจากสลิป...</p>
              <p className="text-xs text-indigo-600">
                กำลังแยกยอดเงิน วันที่ และจับคู่หมวดหมู่ให้อัตโนมัติ
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Right: AI Result Preview & Confirm Form */}
      <div className="lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {savedTxId ? (
            <div className="py-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">
                บันทึกรายการและอัปเดตยอดกระเป๋าเงินเรียบร้อย!
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                รหัสธุรกรรม: <code className="font-mono text-xs">{savedTxId}</code>
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/dashboard"
                  className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                >
                  กลับไปดูที่ Dashboard
                </Link>
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>สแกนสลิปถัดไป</span>
                </button>
              </div>
            </div>
          ) : !extraction ? (
            <div className="py-16 text-center">
              <Sparkles className="mx-auto h-10 w-10 text-indigo-300" />
              <h2 className="mt-3 text-base font-semibold text-slate-800">
                รอรูปสลิปหรือใบเสร็จจากคุณ
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                เมื่ออัปโหลดแล้ว ข้อมูลที่ AI อ่านได้จะมาแสดงที่นี่ให้ตรวจสอบและกดยืนยัน
              </p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-base font-bold text-slate-900">
                    ตรวจสอบข้อมูลก่อนบันทึก
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                    {extraction.documentType}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 font-semibold ${confidenceBadge}`}>
                    มั่นใจ: {extraction.confidence}
                  </span>
                </div>
              </div>

              {duplicateWarning && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">ตรวจพบสลิปที่อาจซ้ำกับรายการเดิมในระบบ</p>
                    <p className="mt-0.5">
                      {duplicateWarning.merchant || 'ไม่ระบุชื่อ'} • ฿
                      {duplicateWarning.amount.toLocaleString('th-TH')} (
                      {duplicateWarning.transactionDate})
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    ประเภท
                  </label>
                  <select
                    value={transactionType}
                    onChange={(e) =>
                      setTransactionType(e.target.value as 'expense' | 'income')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    <option value="expense">รายจ่าย (Expense)</option>
                    <option value="income">รายรับ (Income)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    วันที่ทำรายการ
                  </label>
                  <input
                    type="date"
                    required
                    value={transactionDate}
                    onChange={(e) => setTransactionDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    ร้านค้า / ผู้รับโอน
                  </label>
                  <input
                    type="text"
                    required
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    จำนวนเงิน (บาท)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    หมวดหมู่ (AI แนะนำ)
                  </label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    <option value="">-- ไม่ระบุหมวดหมู่ --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    กระเป๋าเงิน
                  </label>
                  <select
                    required
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} (฿{w.balance.toLocaleString('th-TH')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    เลขอ้างอิงสลิป (Reference Code)
                  </label>
                  <input
                    type="text"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder="ถ้ามี"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    เหตุผลจาก AI / หมายเหตุ
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>
              </div>

              {items.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-700">
                      รายการสินค้าในใบเสร็จ ({items.length} รายการ)
                    </p>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-indigo-700">
                      <input
                        type="checkbox"
                        checked={alsoCreateEntry}
                        onChange={(e) => setAlsoCreateEntry(e.target.checked)}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      <span>สร้างรายการย่อย (Entry + Checklist) ด้วย</span>
                    </label>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {items.map((item, idx) => (
                      <li key={`${item.name}-${idx}`} className="flex justify-between">
                        <span>
                          {item.name} × {item.quantity}
                        </span>
                        <span className="font-medium">
                          ฿{item.totalPrice.toLocaleString('th-TH')}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetAll}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  ล้างค่า
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{saving ? 'กำลังบันทึก...' : 'ยืนยันและบันทึก'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

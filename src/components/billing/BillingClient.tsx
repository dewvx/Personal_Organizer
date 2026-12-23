'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Info,
  Loader2,
  AlertTriangle,
  Sparkles,
  ScanLine,
} from 'lucide-react';

export interface BillingClientProps {
  isPro: boolean;
  usedCount: number;
  limit: number | null;
  aiScanResetAtIso: string | null;
  hasStripeCustomer: boolean;
  stripeCurrentPeriodEndIso: string | null;
  stripeConfigured: boolean;
  status: string | null;
}

function formatThaiDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Bangkok',
  }).format(date);
}

export function BillingClient({
  isPro,
  usedCount,
  limit,
  aiScanResetAtIso,
  hasStripeCustomer,
  stripeCurrentPeriodEndIso,
  stripeConfigured,
  status,
}: BillingClientProps) {
  const [loadingAction, setLoadingAction] = useState<'checkout' | 'portal' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const usagePercent =
    limit && limit > 0 ? Math.min(100, Math.round((usedCount / limit) * 100)) : 100;
  const isAtLimit = !isPro && limit !== null && usedCount >= limit;

  async function handleCheckout() {
    setError(null);
    setLoadingAction('checkout');
    try {
      const res = await fetch('/api/stripe/checkout', { method: 'POST' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || 'ไม่สามารถเริ่มการชำระเงิน Stripe ได้');
        setLoadingAction(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Stripe Checkout');
      setLoadingAction(null);
    }
  }

  async function handlePortal() {
    setError(null);
    setLoadingAction('portal');
    try {
      const res = await fetch('/api/stripe/portal', { method: 'POST' });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setError(data.error || 'ไม่สามารถเปิดหน้าจัดการสมาชิก Stripe ได้');
        setLoadingAction(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError('เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Stripe Billing Portal');
      setLoadingAction(null);
    }
  }

  return (
    <div className="space-y-6">
      {status === 'success' && (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="font-semibold">การชำระเงินสำเร็จ (Stripe Test Mode)</p>
            <p className="mt-0.5 text-emerald-800">
              ขอบคุณที่อัปเกรดเป็นแพ็กเกจ Pro สถานะสิทธิ์จะอัปเดตทันทีเมื่อระบบได้รับ Webhook ยืนยันจาก Stripe
            </p>
          </div>
        </div>
      )}

      {status === 'cancelled' && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">ยกเลิกการชำระเงินแล้ว</p>
            <p className="mt-0.5 text-amber-800">
              ไม่มีการเรียกเก็บค่าใช้จ่ายใดๆ คุณสามารถกลับมาอัปเกรดได้ทุกเมื่อ
            </p>
          </div>
        </div>
      )}

      {!stripeConfigured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">ยังไม่ได้ตั้งค่า Stripe Test Mode ในสภาพแวดล้อม</p>
            <p className="mt-1 text-amber-800">
              กรุณากำหนดค่า <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_SECRET_KEY</code>,{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_PRO_PRICE_ID</code> และ{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_WEBHOOK_SECRET</code> ในไฟล์{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">.env</code> ก่อนทดสอบการชำระเงิน
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <p>{error}</p>
        </div>
      )}

      {/* Usage Overview Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <ScanLine className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  โควตาสแกนสลิป / ใบเสร็จ AI ประจำเดือน
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isPro
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {isPro
                  ? 'สิทธิ์สแกนไม่จำกัดตลอดรอบบิล'
                  : 'รีเซ็ตโควตาอัตโนมัติทุกวันที่ 1 ของเดือน (UTC)'}
                {aiScanResetAtIso ? ` • นับรอบล่าสุด: ${formatThaiDate(aiScanResetAtIso)}` : ''}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-lg font-bold text-slate-900">
              {isPro || limit === null ? 'ไม่จำกัด (Pro)' : `${usedCount} / ${limit} ครั้ง`}
            </p>
            {isPro && stripeCurrentPeriodEndIso && (
              <p className="text-xs text-slate-500">
                รอบบิลปัจจุบันถึง {formatThaiDate(stripeCurrentPeriodEndIso)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                isPro
                  ? 'bg-indigo-600'
                  : isAtLimit
                    ? 'bg-rose-500'
                    : usagePercent >= 80
                      ? 'bg-amber-500'
                      : 'bg-indigo-600'
              }`}
              style={{ width: `${isPro ? 100 : usagePercent}%` }}
            />
          </div>
          {isAtLimit && (
            <p className="mt-2 text-xs font-medium text-rose-600">
              คุณใช้โควตาสแกนสลิป AI ฟรีครบ 20 ครั้งในเดือนนี้แล้ว กรุณาอัปเกรดเป็น Pro เพื่อใช้งานต่อแบบไม่จำกัด
            </p>
          )}
        </div>
      </section>

      {/* Plan Comparison Cards */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Free Plan */}
        <div
          className={`flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-sm ${
            !isPro ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-slate-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Free Plan</h3>
              {!isPro && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  แพ็กเกจปัจจุบัน
                </span>
              )}
            </div>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-bold text-slate-900">฿0</span>
              <span className="text-sm text-slate-500">/ เดือน</span>
            </p>
            <p className="mt-2 text-sm text-slate-600">
              เหมาะสำหรับเริ่มต้นบันทึกรายรับ-รายจ่ายและจัดการงานประจำวัน
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>สแกนสลิป / ใบเสร็จ AI สูงสุด 20 ครั้ง / เดือน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>จัดการกระเป๋าเงิน หมวดหมู่ และงบประมาณรายเดือน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>โหมดหอพัก หารบิลกับเพื่อน และสร้าง PromptPay QR</span>
              </li>
            </ul>
          </div>

          <div className="mt-6">
            <Link
              href="/scan"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              ไปหน้าสแกนสลิป AI
            </Link>
          </div>
        </div>

        {/* Pro Plan */}
        <div
          className={`flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-sm ${
            isPro ? 'border-indigo-500 ring-2 ring-indigo-200' : 'border-indigo-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                <h3 className="text-lg font-bold text-slate-900">Pro Plan</h3>
              </div>
              {isPro ? (
                <span className="rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white">
                  ใช้งานอยู่ (Pro)
                </span>
              ) : (
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                  แนะนำ
                </span>
              )}
            </div>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-bold text-slate-900">Pro</span>
              <span className="text-sm text-slate-500">• รายเดือน (Stripe Test Mode)</span>
            </p>
            <p className="mt-2 text-sm text-slate-600">
              ปลดล็อกการสแกนสลิปและใบเสร็จด้วย Gemini AI แบบไม่จำกัดทุกเดือน
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="font-medium text-slate-900">
                  สแกนสลิป / ใบเสร็จ AI ไม่จำกัดจำนวนครั้ง
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>ฟีเจอร์การเงิน งบประมาณ และโหมดหอพักครบทุกส่วน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>จัดการหรือยกเลิกสมาชิกได้ทันทีผ่าน Stripe Portal</span>
              </li>
            </ul>
          </div>

          <div className="mt-6 space-y-2.5">
            {!isPro && (
              <button
                type="button"
                onClick={handleCheckout}
                disabled={loadingAction !== null || !stripeConfigured}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loadingAction === 'checkout' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังเปิดหน้า Stripe Checkout...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="h-4 w-4" />
                    <span>อัปเกรดเป็น Pro (Stripe Test Mode)</span>
                  </>
                )}
              </button>
            )}

            {hasStripeCustomer && (
              <button
                type="button"
                onClick={handlePortal}
                disabled={loadingAction !== null || !stripeConfigured}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loadingAction === 'portal' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>กำลังเปิด Stripe Billing Portal...</span>
                  </>
                ) : (
                  <>
                    <ExternalLink className="h-4 w-4" />
                    <span>จัดการการสมัครสมาชิก</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

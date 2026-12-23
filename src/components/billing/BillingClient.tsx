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
              กรุณากำหนดค่า <code className="break-all rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_SECRET_KEY</code>,{' '}
              <code className="break-all rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_PRO_PRICE_ID</code> และ{' '}
              <code className="break-all rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">STRIPE_WEBHOOK_SECRET</code> ในไฟล์{' '}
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
      <section className="glass-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF0FF] text-[#5B63F6]">
              <ScanLine className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#1D213A]">
                  โควตาสแกนสลิป / ใบเสร็จ AI ประจำเดือน
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isPro
                      ? 'hero-gradient shadow-none'
                      : 'bg-[#EEF0FF] text-[#596080]'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#7D84A3]">
                {isPro
                  ? 'สิทธิ์สแกนไม่จำกัดตลอดรอบบิล'
                  : 'รีเซ็ตโควตาอัตโนมัติทุกวันที่ 1 ของเดือน (UTC)'}
                {aiScanResetAtIso ? ` • นับรอบล่าสุด: ${formatThaiDate(aiScanResetAtIso)}` : ''}
              </p>
            </div>
          </div>

          <div className="min-w-0 text-left sm:text-right">
            <p className="whitespace-nowrap text-lg font-semibold tabular-nums text-[#1D213A]">
              {isPro || limit === null ? 'ไม่จำกัด (Pro)' : `${usedCount} / ${limit} ครั้ง`}
            </p>
            {isPro && stripeCurrentPeriodEndIso && (
              <p className="text-xs text-[#7D84A3]">
                รอบบิลปัจจุบันถึง {formatThaiDate(stripeCurrentPeriodEndIso)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <div className="h-3 w-full overflow-hidden rounded-full bg-[#ECEFFE]">
            <div
              className={`h-full rounded-full transition-all ${
                isPro
                  ? 'bg-gradient-to-r from-[#5E6BFF] to-[#9C6BFF]'
                  : isAtLimit
                    ? 'bg-rose-500'
                    : usagePercent >= 80
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-[#5E6BFF] to-[#9C6BFF]'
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
      <div className="grid gap-5 md:grid-cols-2">
        {/* Free Plan */}
        <div
          className={`glass-card flex min-w-0 flex-col justify-between p-5 sm:p-6 ${
            !isPro ? 'ring-2 ring-[#C5CAFF]' : ''
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-[#1D213A]">Free Plan</h3>
              {!isPro && (
                <span className="rounded-full bg-[#EEF0FF] px-2.5 py-1 text-xs font-semibold text-[#5B63F6]">
                  แพ็กเกจปัจจุบัน
                </span>
              )}
            </div>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-semibold text-[#1D213A]">฿0</span>
              <span className="text-sm text-[#7D84A3]">/ เดือน</span>
            </p>
            <p className="mt-2 text-sm text-[#596080]">
              เหมาะสำหรับเริ่มต้นบันทึกรายรับ-รายจ่ายและจัดการงานประจำวัน
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#596080]">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>สแกนสลิป / ใบเสร็จ AI สูงสุด 20 ครั้ง / เดือน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>จัดการกระเป๋าเงิน หมวดหมู่ และงบประมาณรายเดือน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>โหมดหอพัก หารบิลกับเพื่อน และสร้าง PromptPay QR</span>
              </li>
            </ul>
          </div>

          <div className="mt-6">
            <Link
              href="/scan"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E3E6F8] bg-white px-4 py-2.5 text-sm font-semibold text-[#596080] transition hover:bg-[#F4F5FF]"
            >
              ไปหน้าสแกนสลิป AI
            </Link>
          </div>
        </div>

        {/* Pro Plan */}
        <div
          className={`glass-card flex min-w-0 flex-col justify-between p-5 sm:p-6 ${
            isPro ? 'ring-2 ring-[#7B6EF6]' : 'ring-1 ring-[#DCE0FF]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#656CF6]" />
                <h3 className="text-lg font-semibold text-[#1D213A]">Pro Plan</h3>
              </div>
              {isPro ? (
                <span className="hero-gradient rounded-full px-2.5 py-1 text-xs font-semibold shadow-none">
                  ใช้งานอยู่ (Pro)
                </span>
              ) : (
                <span className="rounded-full bg-[#EEF0FF] px-2.5 py-1 text-xs font-semibold text-[#5B63F6]">
                  แนะนำ
                </span>
              )}
            </div>
            <p className="mt-2 flex items-baseline gap-1">
              <span className="text-3xl font-semibold text-[#1D213A]">Pro</span>
              <span className="text-sm text-[#7D84A3]">• รายเดือน (Stripe Test Mode)</span>
            </p>
            <p className="mt-2 text-sm text-[#596080]">
              ปลดล็อกการสแกนสลิปและใบเสร็จด้วย Gemini AI แบบไม่จำกัดทุกเดือน
            </p>

            <ul className="mt-5 space-y-2.5 text-sm text-[#596080]">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#656CF6]" />
                <span className="font-semibold text-[#1D213A]">
                  สแกนสลิป / ใบเสร็จ AI ไม่จำกัดจำนวนครั้ง
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#656CF6]" />
                <span>ฟีเจอร์การเงิน งบประมาณ และโหมดหอพักครบทุกส่วน</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[#656CF6]" />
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
                className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed"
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
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E3E6F8] bg-[#F7F8FF] px-4 py-2.5 text-sm font-semibold text-[#1D213A] transition hover:bg-[#EEF0FF] disabled:cursor-not-allowed disabled:opacity-50"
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

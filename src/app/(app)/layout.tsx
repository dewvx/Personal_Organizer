import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  LayoutDashboard,
  ScanLine,
  Wallet,
  ListTodo,
  Building2,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { SignOutButton } from '@/components/layout/SignOutButton';
import { AiAssistantDrawer } from '@/components/ai/AiAssistantDrawer';

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isPro: true },
  });
  const isPro = dbUser?.isPro ?? false;

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">Personal Organizer</p>
            <p className="text-[11px] text-slate-500">v2 • Next.js + Bun</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          <Link
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>ภาพรวม (Dashboard)</span>
          </Link>

          <Link
            href="/scan"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <ScanLine className="h-4 w-4 text-indigo-600" />
            <span>สแกนสลิป / บิล AI</span>
            <span className="ml-auto rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              Gemini
            </span>
          </Link>

          <Link
            href="/finance"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Wallet className="h-4 w-4" />
            <span>กระเป๋า &amp; งบประมาณ</span>
          </Link>

          <Link
            href="/entries"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <ListTodo className="h-4 w-4" />
            <span>รายการ &amp; เช็กลิสต์</span>
          </Link>

          <Link
            href="/dorm"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Building2 className="h-4 w-4" />
            <span>โหมดหอพัก</span>
          </Link>

          <Link
            href="/billing"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
          >
            <CreditCard className="h-4 w-4" />
            <span>แพ็กเกจ &amp; Billing</span>
            <span
              className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                isPro
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {isPro ? 'Pro' : 'Free'}
            </span>
          </Link>
        </nav>

        <div className="border-t border-slate-200 pt-3">
          <div className="mb-2 px-3">
            <p className="truncate text-sm font-semibold text-slate-800">
              {session.user.name || 'ผู้ใช้งาน'}
            </p>
            <p className="truncate text-xs text-slate-500">{session.user.email}</p>
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <Link href="/dashboard" className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="text-sm font-bold text-slate-900">Personal Organizer</span>
        </Link>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href="/dashboard"
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            ภาพรวม
          </Link>
          <Link
            href="/finance"
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            การเงิน
          </Link>
          <Link
            href="/entries"
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            รายการ
          </Link>
          <Link
            href="/dorm"
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            หอพัก
          </Link>
          <Link
            href="/billing"
            className="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            แพ็กเกจ ({isPro ? 'Pro' : 'Free'})
          </Link>
          <Link
            href="/scan"
            className="whitespace-nowrap rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            สแกนสลิป AI
          </Link>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-8">{children}</main>
      <AiAssistantDrawer />
    </div>
  );
}

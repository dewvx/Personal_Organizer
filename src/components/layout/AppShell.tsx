'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2,
  CreditCard,
  Home,
  LayoutDashboard,
  ListTodo,
  ScanLine,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { SignOutButton } from '@/components/layout/SignOutButton';
import { AiAssistantDrawer } from '@/components/ai/AiAssistantDrawer';

interface AppShellProps {
  userName: string;
  userEmail: string;
  isPro: boolean;
  children: React.ReactNode;
}

const DESKTOP_NAV = [
  { href: '/dashboard', label: 'ภาพรวม', icon: LayoutDashboard },
  { href: '/scan', label: 'สแกนสลิป / บิล AI', icon: ScanLine, badge: 'Gemini' },
  { href: '/finance', label: 'กระเป๋า & งบประมาณ', icon: Wallet },
  { href: '/entries', label: 'รายการ & เช็กลิสต์', icon: ListTodo },
  { href: '/dorm', label: 'โหมดหอพัก', icon: Building2 },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getInitial(name: string, email: string): string {
  const source = name.trim() || email.trim() || 'U';
  return Array.from(source)[0]?.toUpperCase() ?? 'U';
}

export function AppShell({
  userName,
  userEmail,
  isPro,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [aiOpen, setAiOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const initial = getInitial(userName, userEmail);

  useEffect(() => {
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profileOpen]);

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/80 bg-white/75 p-4 backdrop-blur-xl md:flex">
        <Link href="/dashboard" className="mb-6 flex items-center gap-3 px-2">
          <div className="hero-gradient flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#1D213A]">
              Personal Organizer
            </p>
            <p className="truncate text-[11px] font-normal text-[#7D84A3]">
              โหมดส่วนตัว • Mobile First
            </p>
          </div>
        </Link>

        <nav className="flex-1 space-y-1.5">
          {DESKTOP_NAV.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm transition ${
                  active
                    ? 'bg-[#EEF0FF] font-medium text-[#5B63F6] shadow-[0_4px_12px_rgba(99,107,255,0.10)]'
                    : 'font-normal text-[#596080] hover:bg-[#F4F5FF] hover:text-[#1D213A]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[#5B63F6]' : 'text-[#7B82A1]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
                {'badge' in item && item.badge && (
                  <span className="ml-auto shrink-0 rounded-full bg-[#E8EAFF] px-2 py-0.5 text-[10px] font-medium text-[#5B63F6]">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          <Link
            href="/billing"
            className={`flex min-h-[44px] items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm transition ${
              isRouteActive(pathname, '/billing')
                ? 'bg-[#EEF0FF] font-medium text-[#5B63F6] shadow-[0_4px_12px_rgba(99,107,255,0.10)]'
                : 'font-normal text-[#596080] hover:bg-[#F4F5FF] hover:text-[#1D213A]'
            }`}
          >
            <CreditCard className="h-4 w-4 shrink-0 text-[#7B82A1]" />
            <span className="truncate">โควตา AI &amp; แพ็กเกจ</span>
            <span
              className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                isPro
                  ? 'hero-gradient shadow-none'
                  : 'bg-[#EEF0FF] text-[#6B7294]'
              }`}
            >
              {isPro ? 'Pro' : 'Free'}
            </span>
          </Link>
        </nav>

        <div className="mt-4 border-t border-[#E6E9FA] pt-3">
          <div className="mb-2 flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B93FF] to-[#B08CFF] text-sm font-medium text-white shadow-sm">
              {initial}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#1D213A]">
                {userName}
              </p>
              <p className="truncate text-xs text-[#7D84A3]">{userEmail}</p>
            </div>
          </div>
          <SignOutButton />
        </div>
      </aside>

      {/* Mobile Compact Top Bar */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between bg-[#F4F5FF]/80 px-4 backdrop-blur-xl md:hidden">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <div className="hero-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl">
            <Sparkles className="h-4 w-4" />
          </div>
          <span className="truncate text-sm font-semibold text-[#1D213A]">
            Personal Organizer
          </span>
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setAiOpen(true)}
            aria-label="เปิดผู้ช่วย AI Assistant"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white bg-white/90 text-[#656CF6] shadow-sm transition active:scale-95"
          >
            <Sparkles className="h-4 w-4" />
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#7C6BFF] ring-2 ring-white" />
          </button>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="เปิดเมนูโปรไฟล์"
            className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#7D86FF] to-[#A98BFF] text-sm font-medium text-white shadow-sm transition active:scale-95"
          >
            {initial}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full min-w-0 flex-1 px-4 pb-28 pt-3 md:p-8 md:pb-8">
        {children}
      </main>

      {/* Mobile Floating Detached Bottom Dock with Center FAB */}
      <nav
        aria-label="เมนูหลัก"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-[28px] border border-white/95 bg-white/90 px-2 py-1.5 shadow-[0_12px_36px_rgba(92,98,214,0.18)] backdrop-blur-2xl md:hidden"
      >
        <div className="grid grid-cols-5 items-center">
          <Link
            href="/dashboard"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition active:scale-95 ${
              isRouteActive(pathname, '/dashboard')
                ? 'bg-[#EEF0FF] font-medium text-[#5B63F6]'
                : 'font-normal text-[#7D84A3]'
            }`}
          >
            <Home className="h-5 w-5" />
            <span className="truncate text-[10px]">ภาพรวม</span>
          </Link>

          <Link
            href="/finance"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition active:scale-95 ${
              isRouteActive(pathname, '/finance')
                ? 'bg-[#EEF0FF] font-medium text-[#5B63F6]'
                : 'font-normal text-[#7D84A3]'
            }`}
          >
            <Wallet className="h-5 w-5" />
            <span className="truncate text-[10px]">การเงิน</span>
          </Link>

          <Link
            href="/scan"
            className="flex min-h-[48px] flex-col items-center justify-end pb-0.5 transition active:scale-95"
          >
            <span
              className={`hero-gradient -mt-7 flex h-14 w-14 items-center justify-center rounded-full ring-4 ring-[#F4F5FF] transition ${
                isRouteActive(pathname, '/scan') ? 'scale-105' : ''
              }`}
            >
              <ScanLine className="h-6 w-6" />
            </span>
            <span
              className={`mt-0.5 truncate text-[10px] ${
                isRouteActive(pathname, '/scan')
                  ? 'font-medium text-[#5B63F6]'
                  : 'font-normal text-[#7D84A3]'
              }`}
            >
              สแกน AI
            </span>
          </Link>

          <Link
            href="/entries"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition active:scale-95 ${
              isRouteActive(pathname, '/entries')
                ? 'bg-[#EEF0FF] font-medium text-[#5B63F6]'
                : 'font-normal text-[#7D84A3]'
            }`}
          >
            <ListTodo className="h-5 w-5" />
            <span className="truncate text-[10px]">รายการ</span>
          </Link>

          <Link
            href="/dorm"
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-2xl px-1 transition active:scale-95 ${
              isRouteActive(pathname, '/dorm')
                ? 'bg-[#EEF0FF] font-medium text-[#5B63F6]'
                : 'font-normal text-[#7D84A3]'
            }`}
          >
            <Building2 className="h-5 w-5" />
            <span className="truncate text-[10px]">หอพัก</span>
          </Link>
        </div>
      </nav>

      {/* Mobile Profile Bottom Sheet */}
      {profileOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-[#1D213A]/30 backdrop-blur-[2px] md:hidden"
            onClick={() => setProfileOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="โปรไฟล์และการตั้งค่า"
            className="fixed inset-x-0 bottom-0 z-50 rounded-t-[28px] border-t border-white bg-white/95 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl md:hidden"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#DCE0F5]" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7D86FF] to-[#A98BFF] text-lg font-medium text-white shadow-sm">
                  {initial}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-medium text-[#1D213A]">
                    {userName}
                  </p>
                  <p className="truncate text-xs text-[#7D84A3]">{userEmail}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="ปิดเมนูโปรไฟล์"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4F5FF] text-[#6B7294]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-2 border-t border-[#ECEFFE] pt-4">
              <Link
                href="/billing"
                className="glass-row flex min-h-[48px] items-center gap-3 px-4 py-3 text-sm font-medium text-[#1D213A] transition active:scale-[0.99]"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EEF0FF] text-[#5B63F6]">
                  <CreditCard className="h-4 w-4" />
                </div>
                <span className="flex-1 truncate">โควตา AI &amp; แพ็กเกจ</span>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                    isPro
                      ? 'hero-gradient shadow-none'
                      : 'bg-[#EEF0FF] text-[#6B7294]'
                  }`}
                >
                  {isPro ? 'Pro' : 'Free'}
                </span>
              </Link>

              <SignOutButton />
            </div>
          </div>
        </>
      )}

      <AiAssistantDrawer isOpen={aiOpen} onOpenChange={setAiOpen} />
    </div>
  );
}

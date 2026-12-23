'use client';

import { LogOut } from 'lucide-react';
import { signOutAction } from '@/actions/authActions';

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button
        type="submit"
        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-[#5E6482] transition hover:bg-rose-50 hover:text-rose-600 active:scale-[0.99]"
      >
        <LogOut className="h-4 w-4 shrink-0" />
        <span>ออกจากระบบ</span>
      </button>
    </form>
  );
}

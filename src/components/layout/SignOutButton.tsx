'use client';

import { LogOut } from 'lucide-react';
import { signOutAction } from '@/actions/authActions';

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <button
        type="submit"
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-rose-50 hover:text-rose-600"
      >
        <LogOut className="h-4 w-4" />
        <span>ออกจากระบบ</span>
      </button>
    </form>
  );
}

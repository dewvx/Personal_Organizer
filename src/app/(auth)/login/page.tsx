'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { Sparkles, Lock, Mail, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('demo@personalorganizer.local');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
        setLoading(false);
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่');
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass-card w-full max-w-md rounded-[28px] p-7 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="hero-gradient flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-[#1D213A]">
              Personal Organizer
            </h1>
            <p className="text-xs font-normal text-[#7D84A3]">
              จัดการการเงินและสแกนสลิปด้วย AI
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#596080]">
              อีเมล
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#949AB8]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="soft-input w-full py-3 pl-10 pr-3.5 text-base sm:text-sm"
                placeholder="you@example.com"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#596080]">
              รหัสผ่าน
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#949AB8]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="soft-input w-full py-3 pl-10 pr-3.5 text-base sm:text-sm"
                placeholder="••••••••"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex min-h-[48px] w-full items-center justify-center gap-2 py-3 text-sm font-medium"
          >
            <span>{loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-5 rounded-2xl border border-[#DCE0FF] bg-[#EEF0FF]/70 p-3.5 text-xs text-[#4C54C7]">
          <p className="font-medium">บัญชีทดสอบ (Demo Seed):</p>
          <p className="mt-0.5 break-all">
            Email: <code className="font-mono">demo@personalorganizer.local</code>
          </p>
          <p>
            Password: <code className="font-mono">demo1234</code>
          </p>
        </div>

        <p className="mt-6 text-center text-sm text-[#7D84A3]">
          ยังไม่มีบัญชี?{' '}
          <Link href="/register" className="font-medium text-[#5B63F6] hover:underline">
            สมัครสมาชิกใหม่
          </Link>
        </p>
      </div>
    </div>
  );
}

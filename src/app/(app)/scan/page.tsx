import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { SlipScannerClient } from '@/components/scan/SlipScannerClient';

export const dynamic = 'force-dynamic';

export default async function ScanPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const [categories, wallets] = await Promise.all([
    prisma.category.findMany({
      where: { userId: session.user.id },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        color: true,
        type: true,
      },
    }),
    prisma.wallet.findMany({
      where: { userId: session.user.id, isArchived: false },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        type: true,
        balance: true,
      },
    }),
  ]);

  const serializedWallets = wallets.map((w) => ({
    id: w.id,
    name: w.name,
    type: w.type,
    balance: Number(w.balance),
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#1D213A] sm:text-2xl">
          สแกนสลิป / ใบเสร็จ AI
        </h1>
        <p className="mt-1 text-xs text-[#7D84A3] sm:text-sm">
          อัปโหลดรูปสลิปโอนเงินหรือใบเสร็จร้านค้า ให้ Gemini AI อ่านยอด วันที่ และแนะนำหมวดหมู่ให้อัตโนมัติ
        </p>
      </div>

      <SlipScannerClient categories={categories} wallets={serializedWallets} />
    </div>
  );
}

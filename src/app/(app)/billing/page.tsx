import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { evaluateAiScanQuota } from '@/lib/quota';
import { BillingClient } from '@/components/billing/BillingClient';

export const dynamic = 'force-dynamic';

export default async function BillingPage({
  searchParams,
}: {
  searchParams?: Promise<{ status?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const [user, resolvedParams] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        isPro: true,
        aiScanCountMonth: true,
        aiScanResetAt: true,
        stripeCustomerId: true,
        stripeCurrentPeriodEnd: true,
      },
    }),
    searchParams ?? Promise.resolve({} as { status?: string }),
  ]);

  if (!user) {
    redirect('/login');
  }

  const quota = evaluateAiScanQuota(user);
  const stripeConfigured = Boolean(
    process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRO_PRICE_ID
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          แพ็กเกจ &amp; การชำระเงิน (Billing)
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          ตรวจสอบโควตาสแกนสลิป AI ประจำเดือน และอัปเกรดเป็น Pro ผ่าน Stripe Test Mode
        </p>
      </div>

      <BillingClient
        isPro={user.isPro}
        usedCount={quota.effectiveCount}
        limit={quota.limit}
        aiScanResetAtIso={user.aiScanResetAt ? user.aiScanResetAt.toISOString() : null}
        hasStripeCustomer={Boolean(user.stripeCustomerId)}
        stripeCurrentPeriodEndIso={
          user.stripeCurrentPeriodEnd ? user.stripeCurrentPeriodEnd.toISOString() : null
        }
        stripeConfigured={stripeConfigured}
        status={resolvedParams?.status ?? null}
      />
    </div>
  );
}

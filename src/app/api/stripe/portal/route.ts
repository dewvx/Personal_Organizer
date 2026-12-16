import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getStripe } from '@/lib/stripe';

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'กรุณาเข้าสู่ระบบก่อนใช้งาน' }, { status: 401 });
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return NextResponse.json(
        { error: 'ยังไม่ได้ตั้งค่า STRIPE_SECRET_KEY ในไฟล์ .env' },
        { status: 500 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { stripeCustomerId: true },
    });

    if (!user?.stripeCustomerId) {
      return NextResponse.json(
        { error: 'ยังไม่มีข้อมูลลูกค้า Stripe กรุณาอัปเกรดก่อน' },
        { status: 400 }
      );
    }

    const stripe = getStripe();
    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
    ).replace(/\/+$/, '');

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${appUrl}/billing`,
    });

    return NextResponse.json({ url: portalSession.url });
  } catch (err) {
    console.error('[Stripe Portal Error]:', err);
    const message =
      err instanceof Error ? err.message : 'ไม่สามารถเปิดหน้าจัดการสมาชิก Stripe ได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

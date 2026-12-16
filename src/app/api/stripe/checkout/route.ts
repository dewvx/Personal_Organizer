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

    const priceId = process.env.STRIPE_PRO_PRICE_ID;
    if (!process.env.STRIPE_SECRET_KEY || !priceId) {
      return NextResponse.json(
        {
          error:
            'ยังไม่ได้ตั้งค่า STRIPE_SECRET_KEY หรือ STRIPE_PRO_PRICE_ID ในไฟล์ .env',
        },
        { status: 500 }
      );
    }

    const stripe = getStripe();

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        email: true,
        name: true,
        isPro: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'ไม่พบข้อมูลผู้ใช้งาน' }, { status: 404 });
    }

    if (user.isPro || user.stripeSubscriptionId) {
      return NextResponse.json(
        {
          error:
            'บัญชีของคุณมีแพ็กเกจ Pro หรือการสมัครสมาชิกที่ใช้งานอยู่แล้ว กรุณาจัดการผ่านหน้า Billing Portal',
        },
        { status: 409 }
      );
    }

    let customerId = user.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name ?? undefined,
        metadata: { userId: user.id },
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { stripeCustomerId: customer.id },
      });
      customerId = customer.id;
    }

    const appUrl = (
      process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
    ).replace(/\/+$/, '');

    const checkoutSession = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      metadata: { userId: user.id },
      subscription_data: {
        metadata: { userId: user.id },
      },
      success_url: `${appUrl}/billing?status=success`,
      cancel_url: `${appUrl}/billing?status=cancelled`,
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (err) {
    console.error('[Stripe Checkout Error]:', err);
    const message =
      err instanceof Error ? err.message : 'ไม่สามารถสร้างหน้าชำระเงิน Stripe ได้';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

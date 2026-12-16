import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { getStripe } from '@/lib/stripe';
import { processStripeWebhookEvent } from '@/lib/stripe-webhook';

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    return NextResponse.json(
      { error: 'Stripe signature header or STRIPE_WEBHOOK_SECRET is missing' },
      { status: 400 }
    );
  }

  if (!process.env.STRIPE_SECRET_KEY) {
    return NextResponse.json(
      { error: 'ยังไม่ได้ตั้งค่า STRIPE_SECRET_KEY ในไฟล์ .env' },
      { status: 500 }
    );
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('[Stripe Webhook Signature Error]:', err);
    return NextResponse.json(
      { error: 'Invalid Stripe webhook signature' },
      { status: 400 }
    );
  }

  try {
    const result = await processStripeWebhookEvent(event);
    return NextResponse.json({ received: true, ...result }, { status: 200 });
  } catch (err) {
    console.error('[Stripe Webhook Processing Error]:', err);
    return NextResponse.json(
      { error: 'Failed to process Stripe webhook event' },
      { status: 500 }
    );
  }
}

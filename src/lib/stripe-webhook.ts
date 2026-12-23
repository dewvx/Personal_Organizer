import type Stripe from 'stripe';
import { prisma } from '@/lib/prisma';

export interface StripeWebhookUserUpdateWhere {
  id?: string;
  isPro?: boolean;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string | null;
}

export interface StripeWebhookUserUpdateData {
  isPro?: boolean;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  stripePriceId?: string | null;
  stripeCurrentPeriodEnd?: Date | null;
}

export interface StripeWebhookDb {
  user: {
    updateMany: (args: {
      where: StripeWebhookUserUpdateWhere;
      data: StripeWebhookUserUpdateData;
    }) => Promise<{ count: number }>;
  };
}

function extractStripeId(
  value: string | { id: string } | null | undefined
): string | null {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id;
}

async function updateWithFallback(
  db: StripeWebhookDb,
  candidates: Array<StripeWebhookUserUpdateWhere | null>,
  data: StripeWebhookUserUpdateData
): Promise<number> {
  for (const where of candidates) {
    if (!where) continue;
    const result = await db.user.updateMany({ where, data });
    if (result.count > 0) {
      return result.count;
    }
  }
  return 0;
}

/**
 * Process a verified Stripe webhook event idempotently against the user billing state.
 */
export async function processStripeWebhookEvent(
  event: Stripe.Event,
  db: StripeWebhookDb = prisma
): Promise<{ handled: boolean; action: string }> {
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId = session.metadata?.userId || null;
      const customerId = extractStripeId(session.customer);
      const subscriptionId = extractStripeId(session.subscription);

      if (!userId && !customerId) {
        return { handled: false, action: 'checkout_missing_user' };
      }

      const data: StripeWebhookUserUpdateData = {
        isPro: true,
        ...(customerId ? { stripeCustomerId: customerId } : {}),
        ...(subscriptionId ? { stripeSubscriptionId: subscriptionId } : {}),
      };

      await updateWithFallback(
        db,
        [
          subscriptionId ? { stripeSubscriptionId: subscriptionId } : null,
          userId ? { id: userId, stripeSubscriptionId: null } : null,
          customerId
            ? { stripeCustomerId: customerId, stripeSubscriptionId: null }
            : null,
          userId ? { id: userId, isPro: false } : null,
          customerId ? { stripeCustomerId: customerId, isPro: false } : null,
        ],
        data
      );

      return { handled: true, action: 'checkout_completed' };
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.userId || null;
      const customerId = extractStripeId(subscription.customer);
      const firstItem = subscription.items?.data?.[0];
      const priceId = firstItem?.price?.id ?? null;
      const periodEndUnix = firstItem?.current_period_end ?? null;
      const currentPeriodEnd =
        typeof periodEndUnix === 'number' ? new Date(periodEndUnix * 1000) : null;
      const isPro =
        subscription.status === 'active' || subscription.status === 'trialing';

      const data: StripeWebhookUserUpdateData = {
        isPro,
        ...(customerId ? { stripeCustomerId: customerId } : {}),
        stripeSubscriptionId: subscription.id,
        stripePriceId: priceId,
        stripeCurrentPeriodEnd: currentPeriodEnd,
      };

      await updateWithFallback(
        db,
        [
          { stripeSubscriptionId: subscription.id },
          userId ? { id: userId, stripeSubscriptionId: null } : null,
          customerId
            ? { stripeCustomerId: customerId, stripeSubscriptionId: null }
            : null,
          ...(isPro
            ? [
                userId ? { id: userId, isPro: false } : null,
                customerId ? { stripeCustomerId: customerId, isPro: false } : null,
              ]
            : []),
        ],
        data
      );

      return {
        handled: true,
        action:
          event.type === 'customer.subscription.created'
            ? 'subscription_created'
            : 'subscription_updated',
      };
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.userId || null;
      const customerId = extractStripeId(subscription.customer);

      const data: StripeWebhookUserUpdateData = {
        isPro: false,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
      };

      await updateWithFallback(
        db,
        [
          { stripeSubscriptionId: subscription.id },
          userId ? { id: userId, stripeSubscriptionId: null } : null,
          customerId
            ? { stripeCustomerId: customerId, stripeSubscriptionId: null }
            : null,
        ],
        data
      );

      return { handled: true, action: 'subscription_deleted' };
    }

    default:
      return { handled: false, action: 'ignored' };
  }
}

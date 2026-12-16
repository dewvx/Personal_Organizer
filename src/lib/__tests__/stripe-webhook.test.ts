import { describe, expect, it } from 'bun:test';
import type Stripe from 'stripe';
import { processStripeWebhookEvent, type StripeWebhookDb } from '../stripe-webhook';

function createMockDb() {
  const calls: Array<{
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }> = [];

  const db: StripeWebhookDb = {
    user: {
      async updateMany(args) {
        calls.push({
          where: args.where as Record<string, unknown>,
          data: args.data as Record<string, unknown>,
        });
        return { count: 1 };
      },
    },
  };

  return { db, calls };
}

describe('processStripeWebhookEvent', () => {
  it('activates Pro on checkout.session.completed and supports idempotent replay', async () => {
    const { db, calls } = createMockDb();

    const event = {
      id: 'evt_checkout_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_123',
          customer: 'cus_test_123',
          subscription: 'sub_test_123',
          metadata: { userId: 'user_1' },
        },
      },
    } as unknown as Stripe.Event;

    const first = await processStripeWebhookEvent(event, db);
    const second = await processStripeWebhookEvent(event, db);

    expect(first.handled).toBe(true);
    expect(second.handled).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      where: { id: 'user_1' },
      data: {
        isPro: true,
        stripeCustomerId: 'cus_test_123',
        stripeSubscriptionId: 'sub_test_123',
      },
    });
    expect(calls[1]).toEqual(calls[0]);
  });

  it('updates isPro based on subscription status in customer.subscription.updated', async () => {
    const { db, calls } = createMockDb();
    const periodEnd = 1798761600; // 2027-01-01T00:00:00.000Z

    const activeEvent = {
      id: 'evt_sub_active',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_test_123',
          customer: 'cus_test_123',
          status: 'active',
          metadata: { userId: 'user_1' },
          items: {
            data: [
              {
                price: { id: 'price_pro_1' },
                current_period_end: periodEnd,
              },
            ],
          },
        },
      },
    } as unknown as Stripe.Event;

    const resActive = await processStripeWebhookEvent(activeEvent, db);
    expect(resActive.handled).toBe(true);
    expect(calls[0]).toEqual({
      where: { id: 'user_1' },
      data: {
        isPro: true,
        stripeCustomerId: 'cus_test_123',
        stripeSubscriptionId: 'sub_test_123',
        stripePriceId: 'price_pro_1',
        stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
      },
    });

    for (const status of ['canceled', 'unpaid', 'past_due'] as const) {
      const inactiveEvent = {
        id: `evt_sub_${status}`,
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_test_123',
            customer: 'cus_test_123',
            status,
            metadata: {},
            items: {
              data: [
                {
                  price: { id: 'price_pro_1' },
                  current_period_end: periodEnd,
                },
              ],
            },
          },
        },
      } as unknown as Stripe.Event;

      const res = await processStripeWebhookEvent(inactiveEvent, db);
      expect(res.handled).toBe(true);
      const lastCall = calls[calls.length - 1];
      expect(lastCall?.data.isPro).toBe(false);
    }
  });

  it('revokes Pro and clears subscription fields on customer.subscription.deleted', async () => {
    const { db, calls } = createMockDb();

    const event = {
      id: 'evt_sub_deleted',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_test_123',
          customer: 'cus_test_123',
          status: 'canceled',
          metadata: {},
          items: { data: [] },
        },
      },
    } as unknown as Stripe.Event;

    const result = await processStripeWebhookEvent(event, db);
    expect(result.handled).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual({
      where: { stripeSubscriptionId: 'sub_test_123' },
      data: {
        isPro: false,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
      },
    });
  });

  it('ignores unrecognized event types without DB writes', async () => {
    const { db, calls } = createMockDb();

    const event = {
      id: 'evt_unknown',
      type: 'charge.refunded',
      data: {
        object: {},
      },
    } as unknown as Stripe.Event;

    const result = await processStripeWebhookEvent(event, db);
    expect(result).toEqual({ handled: false, action: 'ignored' });
    expect(calls).toHaveLength(0);
  });
});

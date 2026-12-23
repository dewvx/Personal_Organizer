import { describe, expect, it } from 'bun:test';
import type Stripe from 'stripe';
import {
  processStripeWebhookEvent,
  type StripeWebhookDb,
  type StripeWebhookUserUpdateWhere,
} from '../stripe-webhook';

interface MockUserRow {
  id: string;
  isPro: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  stripePriceId: string | null;
  stripeCurrentPeriodEnd: Date | null;
}

function matchesWhere(row: MockUserRow, where: StripeWebhookUserUpdateWhere): boolean {
  if (where.id !== undefined && row.id !== where.id) {
    return false;
  }
  if (where.isPro !== undefined && row.isPro !== where.isPro) {
    return false;
  }
  if (
    where.stripeCustomerId !== undefined &&
    row.stripeCustomerId !== where.stripeCustomerId
  ) {
    return false;
  }
  if (
    where.stripeSubscriptionId !== undefined &&
    row.stripeSubscriptionId !== where.stripeSubscriptionId
  ) {
    return false;
  }
  return true;
}

function createStatefulMockDb(initialUsers: MockUserRow[]) {
  const users = initialUsers.map((u) => ({ ...u }));
  const calls: Array<{
    where: StripeWebhookUserUpdateWhere;
    data: Record<string, unknown>;
    count: number;
  }> = [];

  const db: StripeWebhookDb = {
    user: {
      async updateMany({ where, data }) {
        let count = 0;
        for (const row of users) {
          if (matchesWhere(row, where)) {
            count += 1;
            if (data.isPro !== undefined) row.isPro = data.isPro;
            if (data.stripeCustomerId !== undefined) {
              row.stripeCustomerId = data.stripeCustomerId;
            }
            if (data.stripeSubscriptionId !== undefined) {
              row.stripeSubscriptionId = data.stripeSubscriptionId;
            }
            if (data.stripePriceId !== undefined) {
              row.stripePriceId = data.stripePriceId;
            }
            if (data.stripeCurrentPeriodEnd !== undefined) {
              row.stripeCurrentPeriodEnd = data.stripeCurrentPeriodEnd;
            }
          }
        }
        calls.push({ where, data: data as Record<string, unknown>, count });
        return { count };
      },
    },
  };

  return { db, users, calls };
}

describe('processStripeWebhookEvent', () => {
  it('activates Pro on checkout.session.completed and supports idempotent replay', async () => {
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_1',
        isPro: false,
        stripeCustomerId: null,
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
      },
    ]);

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
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: true,
      stripeCustomerId: 'cus_test_123',
      stripeSubscriptionId: 'sub_test_123',
      stripePriceId: null,
      stripeCurrentPeriodEnd: null,
    });
  });

  it('updates isPro based on subscription status in customer.subscription.updated', async () => {
    const periodEnd = 1798761600; // 2027-01-01T00:00:00.000Z
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_1',
        isPro: false,
        stripeCustomerId: 'cus_test_123',
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
      },
    ]);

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
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: true,
      stripeCustomerId: 'cus_test_123',
      stripeSubscriptionId: 'sub_test_123',
      stripePriceId: 'price_pro_1',
      stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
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
      expect(users[0]?.isPro).toBe(false);
    }
  });

  it('does not allow stale subscription.updated to overwrite a newer active subscription', async () => {
    const periodEnd = 1798761600;
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_1',
        isPro: true,
        stripeCustomerId: 'cus_test_123',
        stripeSubscriptionId: 'sub_new_active',
        stripePriceId: 'price_pro_1',
        stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
      },
    ]);

    const staleEvent = {
      id: 'evt_sub_old_canceled',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_old_1',
          customer: 'cus_test_123',
          status: 'canceled',
          metadata: { userId: 'user_1' },
          items: {
            data: [
              {
                price: { id: 'price_pro_old' },
                current_period_end: 1700000000,
              },
            ],
          },
        },
      },
    } as unknown as Stripe.Event;

    const result = await processStripeWebhookEvent(staleEvent, db);
    expect(result.handled).toBe(true);
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: true,
      stripeCustomerId: 'cus_test_123',
      stripeSubscriptionId: 'sub_new_active',
      stripePriceId: 'price_pro_1',
      stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
    });
  });

  it('revokes Pro on matching subscription.deleted and protects newer active subscription from stale deleted event', async () => {
    const periodEnd = new Date('2027-01-01T00:00:00.000Z');
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_1',
        isPro: true,
        stripeCustomerId: 'cus_test_123',
        stripeSubscriptionId: 'sub_new_active',
        stripePriceId: 'price_pro_1',
        stripeCurrentPeriodEnd: periodEnd,
      },
    ]);

    const staleDeletedEvent = {
      id: 'evt_sub_old_deleted',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_old_1',
          customer: 'cus_test_123',
          status: 'canceled',
          metadata: { userId: 'user_1' },
          items: { data: [] },
        },
      },
    } as unknown as Stripe.Event;

    const staleResult = await processStripeWebhookEvent(staleDeletedEvent, db);
    expect(staleResult.handled).toBe(true);
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: true,
      stripeCustomerId: 'cus_test_123',
      stripeSubscriptionId: 'sub_new_active',
      stripePriceId: 'price_pro_1',
      stripeCurrentPeriodEnd: periodEnd,
    });

    const activeDeletedEvent = {
      id: 'evt_sub_new_deleted',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_new_active',
          customer: 'cus_test_123',
          status: 'canceled',
          metadata: { userId: 'user_1' },
          items: { data: [] },
        },
      },
    } as unknown as Stripe.Event;

    const activeResult = await processStripeWebhookEvent(activeDeletedEvent, db);
    expect(activeResult.handled).toBe(true);
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: false,
      stripeCustomerId: 'cus_test_123',
      stripeSubscriptionId: null,
      stripePriceId: null,
      stripeCurrentPeriodEnd: null,
    });
  });

  it('ignores unrecognized event types without DB writes', async () => {
    const { db, calls } = createStatefulMockDb([]);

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

  it('sets isPro true when customer.subscription.updated has status trialing', async () => {
    const periodEnd = 1798761600;
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_trial',
        isPro: false,
        stripeCustomerId: 'cus_trial_1',
        stripeSubscriptionId: null,
        stripePriceId: null,
        stripeCurrentPeriodEnd: null,
      },
    ]);

    const trialingEvent = {
      id: 'evt_sub_trialing',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_trial_1',
          customer: 'cus_trial_1',
          status: 'trialing',
          metadata: { userId: 'user_trial' },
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

    const result = await processStripeWebhookEvent(trialingEvent, db);
    expect(result).toEqual({ handled: true, action: 'subscription_updated' });
    expect(users[0]).toEqual({
      id: 'user_trial',
      isPro: true,
      stripeCustomerId: 'cus_trial_1',
      stripeSubscriptionId: 'sub_trial_1',
      stripePriceId: 'price_pro_1',
      stripeCurrentPeriodEnd: new Date(periodEnd * 1000),
    });
  });

  it('returns checkout_missing_user with zero DB writes when userId and customer are absent', async () => {
    const { db, calls } = createStatefulMockDb([]);

    const event = {
      id: 'evt_checkout_missing',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_missing',
          customer: null,
          subscription: 'sub_orphan',
          metadata: {},
        },
      },
    } as unknown as Stripe.Event;

    const result = await processStripeWebhookEvent(event, db);
    expect(result).toEqual({ handled: false, action: 'checkout_missing_user' });
    expect(calls).toHaveLength(0);
  });

  it('prevents out-of-order checkout.session.completed replay from overwriting a newer subscription', async () => {
    const periodEnd = new Date('2027-01-01T00:00:00.000Z');
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_1',
        isPro: true,
        stripeCustomerId: 'cus_new',
        stripeSubscriptionId: 'sub_new',
        stripePriceId: 'price_pro_new',
        stripeCurrentPeriodEnd: periodEnd,
      },
    ]);

    const staleCheckoutEvent = {
      id: 'evt_checkout_old',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_old',
          customer: 'cus_old',
          subscription: 'sub_old',
          metadata: { userId: 'user_1' },
        },
      },
    } as unknown as Stripe.Event;

    const staleResult = await processStripeWebhookEvent(staleCheckoutEvent, db);
    expect(staleResult).toEqual({ handled: true, action: 'checkout_completed' });
    expect(users[0]).toEqual({
      id: 'user_1',
      isPro: true,
      stripeCustomerId: 'cus_new',
      stripeSubscriptionId: 'sub_new',
      stripePriceId: 'price_pro_new',
      stripeCurrentPeriodEnd: periodEnd,
    });

    const replayNewCheckoutEvent = {
      id: 'evt_checkout_new_replay',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_new',
          customer: 'cus_new',
          subscription: 'sub_new',
          metadata: { userId: 'user_1' },
        },
      },
    } as unknown as Stripe.Event;

    const replayResult = await processStripeWebhookEvent(replayNewCheckoutEvent, db);
    expect(replayResult).toEqual({ handled: true, action: 'checkout_completed' });
    expect(users[0]?.stripeSubscriptionId).toBe('sub_new');
    expect(users[0]?.isPro).toBe(true);
  });

  it('allows resubscribing via checkout and active subscription.updated after prior subscription became inactive', async () => {
    const periodEnd = 1800000000;
    const { db, users } = createStatefulMockDb([
      {
        id: 'user_resub',
        isPro: false,
        stripeCustomerId: 'cus_resub',
        stripeSubscriptionId: 'sub_old_canceled',
        stripePriceId: 'price_old',
        stripeCurrentPeriodEnd: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);

    const newCheckout = {
      id: 'evt_checkout_resub',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_resub',
          customer: 'cus_resub',
          subscription: 'sub_new_active',
          metadata: { userId: 'user_resub' },
        },
      },
    } as unknown as Stripe.Event;

    await processStripeWebhookEvent(newCheckout, db);
    expect(users[0]?.isPro).toBe(true);
    expect(users[0]?.stripeSubscriptionId).toBe('sub_new_active');

    users[0]!.isPro = false;
    const activeSubEvent = {
      id: 'evt_sub_resub',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_new_active_2',
          customer: 'cus_resub',
          status: 'active',
          metadata: { userId: 'user_resub' },
          items: {
            data: [
              {
                price: { id: 'price_new' },
                current_period_end: periodEnd,
              },
            ],
          },
        },
      },
    } as unknown as Stripe.Event;

    await processStripeWebhookEvent(activeSubEvent, db);
    expect(users[0]?.isPro).toBe(true);
    expect(users[0]?.stripeSubscriptionId).toBe('sub_new_active_2');
    expect(users[0]?.stripePriceId).toBe('price_new');
  });
});

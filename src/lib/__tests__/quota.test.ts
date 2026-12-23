import { describe, expect, it } from 'bun:test';
import {
  evaluateAiScanQuota,
  FREE_MONTHLY_AI_SCAN_LIMIT,
  refundAiScanQuota,
  reserveAiScanQuota,
  type QuotaDb,
  type QuotaEvaluationUser,
} from '../quota';

interface MockQuotaUser extends QuotaEvaluationUser {
  id: string;
}

function createMockQuotaDb(initialUsers: MockQuotaUser[]) {
  const users = initialUsers.map((u) => ({
    ...u,
    aiScanResetAt: u.aiScanResetAt ? new Date(u.aiScanResetAt.getTime()) : null,
  }));

  const db: QuotaDb = {
    user: {
      async findUnique({ where }) {
        const found = users.find((u) => u.id === where.id);
        if (!found) return null;
        return {
          isPro: found.isPro,
          aiScanCountMonth: found.aiScanCountMonth,
          aiScanResetAt: found.aiScanResetAt
            ? new Date(found.aiScanResetAt.getTime())
            : null,
        };
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const row of users) {
          if (row.id !== where.id) continue;
          if (where.isPro !== undefined && row.isPro !== where.isPro) continue;

          if (where.OR) {
            const matchedOr = where.OR.some((clause) => {
              if ('aiScanResetAt' in clause && clause.aiScanResetAt === null) {
                return row.aiScanResetAt === null;
              }
              if ('aiScanResetAt' in clause && clause.aiScanResetAt !== null) {
                return (
                  row.aiScanResetAt !== null &&
                  row.aiScanResetAt.getTime() < clause.aiScanResetAt.lt.getTime()
                );
              }
              return false;
            });
            if (!matchedOr) continue;
          }

          if (where.aiScanResetAt) {
            if (
              row.aiScanResetAt === null ||
              row.aiScanResetAt.getTime() < where.aiScanResetAt.gte.getTime()
            ) {
              continue;
            }
          }

          if (where.aiScanCountMonth) {
            if (
              'lt' in where.aiScanCountMonth &&
              !(row.aiScanCountMonth < where.aiScanCountMonth.lt)
            ) {
              continue;
            }
            if (
              'gt' in where.aiScanCountMonth &&
              !(row.aiScanCountMonth > where.aiScanCountMonth.gt)
            ) {
              continue;
            }
          }

          count += 1;
          if (typeof data.aiScanCountMonth === 'number') {
            row.aiScanCountMonth = data.aiScanCountMonth;
          } else if (data.aiScanCountMonth && 'increment' in data.aiScanCountMonth) {
            row.aiScanCountMonth += data.aiScanCountMonth.increment;
          } else if (data.aiScanCountMonth && 'decrement' in data.aiScanCountMonth) {
            row.aiScanCountMonth -= data.aiScanCountMonth.decrement;
          }
          if (data.aiScanResetAt !== undefined) {
            row.aiScanResetAt = new Date(data.aiScanResetAt.getTime());
          }
        }
        return { count };
      },
    },
  };

  return { db, users };
}

describe('evaluateAiScanQuota', () => {
  const now = new Date('2026-12-16T10:00:00.000Z');

  it('allows free user below the monthly limit in the current UTC month', () => {
    const result = evaluateAiScanQuota(
      {
        isPro: false,
        aiScanCountMonth: 19,
        aiScanResetAt: new Date('2026-12-01T00:00:00.000Z'),
      },
      now
    );

    expect(FREE_MONTHLY_AI_SCAN_LIMIT).toBe(20);
    expect(result).toEqual({
      allowed: true,
      effectiveCount: 19,
      needsReset: false,
      limit: 20,
    });
  });

  it('blocks free user at or above the monthly limit in the current UTC month', () => {
    const result = evaluateAiScanQuota(
      {
        isPro: false,
        aiScanCountMonth: 20,
        aiScanResetAt: new Date('2026-12-10T15:30:00.000Z'),
      },
      now
    );

    expect(result).toEqual({
      allowed: false,
      effectiveCount: 20,
      needsReset: false,
      limit: 20,
    });
  });

  it('resets free user quota when aiScanResetAt is in a previous UTC month or previous year same month', () => {
    const prevMonth = evaluateAiScanQuota(
      {
        isPro: false,
        aiScanCountMonth: 20,
        aiScanResetAt: new Date('2026-11-30T23:59:59.000Z'),
      },
      now
    );

    expect(prevMonth).toEqual({
      allowed: true,
      effectiveCount: 0,
      needsReset: true,
      limit: 20,
    });

    const prevYearSameMonth = evaluateAiScanQuota(
      {
        isPro: false,
        aiScanCountMonth: 20,
        aiScanResetAt: new Date('2025-12-16T10:00:00.000Z'),
      },
      now
    );

    expect(prevYearSameMonth).toEqual({
      allowed: true,
      effectiveCount: 0,
      needsReset: true,
      limit: 20,
    });
  });

  it('resets free user quota when aiScanResetAt is null', () => {
    const result = evaluateAiScanQuota(
      {
        isPro: false,
        aiScanCountMonth: 5,
        aiScanResetAt: null,
      },
      now
    );

    expect(result).toEqual({
      allowed: true,
      effectiveCount: 0,
      needsReset: true,
      limit: 20,
    });
  });

  it('allows Pro user regardless of scan count and returns limit null', () => {
    const result = evaluateAiScanQuota(
      {
        isPro: true,
        aiScanCountMonth: 99,
        aiScanResetAt: new Date('2026-12-05T00:00:00.000Z'),
      },
      now
    );

    expect(result).toEqual({
      allowed: true,
      effectiveCount: 99,
      needsReset: false,
      limit: null,
    });
  });
});

describe('reserveAiScanQuota & refundAiScanQuota', () => {
  const now = new Date('2026-12-16T10:00:00.000Z');

  it('allows only one of two concurrent calls for a free user at 19/20', async () => {
    const { db, users } = createMockQuotaDb([
      {
        id: 'user_free',
        isPro: false,
        aiScanCountMonth: 19,
        aiScanResetAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);

    const [first, second] = await Promise.all([
      reserveAiScanQuota('user_free', now, db),
      reserveAiScanQuota('user_free', now, db),
    ]);

    expect(first).toEqual({ allowed: true, reserved: true, isPro: false });
    expect(second).toEqual({
      allowed: false,
      reason: 'quota_exceeded',
      limit: FREE_MONTHLY_AI_SCAN_LIMIT,
      used: 20,
    });
    expect(users[0]?.aiScanCountMonth).toBe(20);
  });

  it('resets once on month rollover and increments to 2 on a concurrent second call', async () => {
    const { db, users } = createMockQuotaDb([
      {
        id: 'user_rollover',
        isPro: false,
        aiScanCountMonth: 20,
        aiScanResetAt: new Date('2026-11-28T12:00:00.000Z'),
      },
    ]);

    const [first, second] = await Promise.all([
      reserveAiScanQuota('user_rollover', now, db),
      reserveAiScanQuota('user_rollover', now, db),
    ]);

    expect(first).toEqual({ allowed: true, reserved: true, isPro: false });
    expect(second).toEqual({ allowed: true, reserved: true, isPro: false });
    expect(users[0]?.aiScanCountMonth).toBe(2);
    expect(users[0]?.aiScanResetAt).toEqual(now);
  });

  it('allows Pro user without reserving or changing scan count', async () => {
    const { db, users } = createMockQuotaDb([
      {
        id: 'user_pro',
        isPro: true,
        aiScanCountMonth: 50,
        aiScanResetAt: new Date('2026-12-01T00:00:00.000Z'),
      },
    ]);

    const result = await reserveAiScanQuota('user_pro', now, db);
    expect(result).toEqual({ allowed: true, reserved: false, isPro: true });
    expect(users[0]?.aiScanCountMonth).toBe(50);
  });

  it('returns not_found when user does not exist', async () => {
    const { db } = createMockQuotaDb([]);
    const result = await reserveAiScanQuota('missing_user', now, db);
    expect(result).toEqual({
      allowed: false,
      reason: 'not_found',
      limit: FREE_MONTHLY_AI_SCAN_LIMIT,
      used: 0,
    });
  });

  it('refunds reserved free-user scan from 20 back to 19 and never drops below 0', async () => {
    const { db, users } = createMockQuotaDb([
      {
        id: 'user_free',
        isPro: false,
        aiScanCountMonth: 20,
        aiScanResetAt: new Date('2026-12-10T00:00:00.000Z'),
      },
      {
        id: 'user_zero',
        isPro: false,
        aiScanCountMonth: 0,
        aiScanResetAt: new Date('2026-12-10T00:00:00.000Z'),
      },
    ]);

    await refundAiScanQuota('user_free', db);
    await refundAiScanQuota('user_zero', db);

    expect(users[0]?.aiScanCountMonth).toBe(19);
    expect(users[1]?.aiScanCountMonth).toBe(0);
  });
});

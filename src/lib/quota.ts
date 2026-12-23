import { prisma } from '@/lib/prisma';

export const FREE_MONTHLY_AI_SCAN_LIMIT = 20;

export interface QuotaEvaluationUser {
  isPro: boolean;
  aiScanCountMonth: number;
  aiScanResetAt: Date | null;
}

export interface AiScanQuotaResult {
  allowed: boolean;
  effectiveCount: number;
  needsReset: boolean;
  limit: number | null;
}

export interface QuotaDb {
  user: {
    findUnique: (args: {
      where: { id: string };
      select: {
        isPro: true;
        aiScanCountMonth: true;
        aiScanResetAt: true;
      };
    }) => Promise<QuotaEvaluationUser | null>;
    updateMany: (args: {
      where: {
        id: string;
        isPro?: boolean;
        OR?: Array<{ aiScanResetAt: null } | { aiScanResetAt: { lt: Date } }>;
        aiScanResetAt?: { gte: Date };
        aiScanCountMonth?: { lt: number } | { gt: number };
      };
      data: {
        aiScanCountMonth?: number | { increment: number } | { decrement: number };
        aiScanResetAt?: Date;
      };
    }) => Promise<{ count: number }>;
  };
}

export type ReserveAiScanQuotaResult =
  | { allowed: true; reserved: boolean; isPro: boolean }
  | { allowed: false; reason: 'not_found' | 'quota_exceeded'; limit: number; used: number };

/**
 * Evaluate whether a user is allowed to perform an AI slip scan for the current UTC month.
 */
export function evaluateAiScanQuota(
  user: QuotaEvaluationUser,
  now: Date = new Date()
): AiScanQuotaResult {
  if (user.isPro) {
    return {
      allowed: true,
      effectiveCount: user.aiScanCountMonth,
      needsReset: false,
      limit: null,
    };
  }

  const resetAt = user.aiScanResetAt;
  const isSameUtcMonth =
    resetAt !== null &&
    resetAt.getUTCFullYear() === now.getUTCFullYear() &&
    resetAt.getUTCMonth() === now.getUTCMonth();

  if (!isSameUtcMonth) {
    return {
      allowed: true,
      effectiveCount: 0,
      needsReset: true,
      limit: FREE_MONTHLY_AI_SCAN_LIMIT,
    };
  }

  return {
    allowed: user.aiScanCountMonth < FREE_MONTHLY_AI_SCAN_LIMIT,
    effectiveCount: user.aiScanCountMonth,
    needsReset: false,
    limit: FREE_MONTHLY_AI_SCAN_LIMIT,
  };
}

/**
 * Atomically reserve one monthly AI slip scan slot for a free user, or allow Pro users without capping.
 */
export async function reserveAiScanQuota(
  userId: string,
  now: Date = new Date(),
  db: QuotaDb = prisma
): Promise<ReserveAiScanQuotaResult> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { isPro: true, aiScanCountMonth: true, aiScanResetAt: true },
  });

  if (!user) {
    return {
      allowed: false,
      reason: 'not_found',
      limit: FREE_MONTHLY_AI_SCAN_LIMIT,
      used: 0,
    };
  }

  if (user.isPro) {
    return { allowed: true, reserved: false, isPro: true };
  }

  const startOfUtcMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  );

  const rollover = await db.user.updateMany({
    where: {
      id: userId,
      isPro: false,
      OR: [{ aiScanResetAt: null }, { aiScanResetAt: { lt: startOfUtcMonth } }],
    },
    data: {
      aiScanCountMonth: 1,
      aiScanResetAt: now,
    },
  });
  if (rollover.count === 1) {
    return { allowed: true, reserved: true, isPro: false };
  }

  const increment = await db.user.updateMany({
    where: {
      id: userId,
      isPro: false,
      aiScanResetAt: { gte: startOfUtcMonth },
      aiScanCountMonth: { lt: FREE_MONTHLY_AI_SCAN_LIMIT },
    },
    data: {
      aiScanCountMonth: { increment: 1 },
    },
  });
  if (increment.count === 1) {
    return { allowed: true, reserved: true, isPro: false };
  }

  return {
    allowed: false,
    reason: 'quota_exceeded',
    limit: FREE_MONTHLY_AI_SCAN_LIMIT,
    used: Math.max(user.aiScanCountMonth, FREE_MONTHLY_AI_SCAN_LIMIT),
  };
}

/**
 * Atomically refund one reserved AI slip scan slot for a free user when extraction fails.
 */
export async function refundAiScanQuota(
  userId: string,
  db: QuotaDb = prisma
): Promise<void> {
  await db.user.updateMany({
    where: {
      id: userId,
      isPro: false,
      aiScanCountMonth: { gt: 0 },
    },
    data: {
      aiScanCountMonth: { decrement: 1 },
    },
  });
}

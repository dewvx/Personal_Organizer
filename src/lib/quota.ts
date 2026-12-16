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

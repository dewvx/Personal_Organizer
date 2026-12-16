import { describe, expect, it } from 'bun:test';
import { evaluateAiScanQuota, FREE_MONTHLY_AI_SCAN_LIMIT } from '../quota';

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

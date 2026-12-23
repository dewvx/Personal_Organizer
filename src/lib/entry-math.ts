export interface EntryItemSummaryInput {
  amount: number;
  quantity: number;
  isCompleted: boolean;
}

export interface EntryItemsSummary {
  totalAmount: number;
  completedCount: number;
  totalCount: number;
  progressPercent: number;
}

/** Summarize checklist sub-items: exact satang sum, completion counts, and rounded progress percentage. */
export function summarizeEntryItems(
  items: ReadonlyArray<EntryItemSummaryInput>
): EntryItemsSummary {
  const totalCount = items.length;
  let totalSatang = 0;
  let completedCount = 0;

  for (const item of items) {
    const safeAmount = Number.isFinite(item.amount) ? item.amount : 0;
    totalSatang += Math.round(safeAmount * 100);
    if (item.isCompleted === true) {
      completedCount += 1;
    }
  }

  const totalAmount = totalSatang / 100;
  const progressPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  return {
    totalAmount,
    completedCount,
    totalCount,
    progressPercent,
  };
}

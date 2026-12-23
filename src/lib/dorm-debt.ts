import { formatBaht } from './format';

export interface DormBillSummaryInput {
  id: string;
  title: string;
  paidByMe: boolean;
  shares: Array<{
    friendId: string;
    amount: number;
    isSettled: boolean;
    friend: {
      id: string;
      name: string;
      promptpayNumber: string | null;
    };
  }>;
}

export interface DormFriendDebt {
  friendId: string;
  friendName: string;
  promptpayNumber: string | null;
  netAmount: number;
}

export interface DormDebtSummary {
  owedToMeTotal: number;
  iOweTotal: number;
  byFriend: DormFriendDebt[];
}

/**
 * Aggregate unsettled dorm bill shares per friend in exact satang.
 * Positive `netAmount` means the friend owes the user; negative means the user owes the friend.
 */
export function summarizeDormDebts(bills: DormBillSummaryInput[]): DormDebtSummary {
  const byFriendMap = new Map<
    string,
    {
      friendId: string;
      friendName: string;
      promptpayNumber: string | null;
      netSatang: number;
    }
  >();

  for (const bill of bills) {
    const sign = bill.paidByMe ? 1 : -1;
    for (const share of bill.shares) {
      if (share.isSettled) {
        continue;
      }
      const satang = Math.round(share.amount * 100);
      if (satang === 0) {
        continue;
      }
      const existing = byFriendMap.get(share.friendId);
      if (existing) {
        existing.netSatang += sign * satang;
      } else {
        byFriendMap.set(share.friendId, {
          friendId: share.friendId,
          friendName: share.friend.name,
          promptpayNumber: share.friend.promptpayNumber,
          netSatang: sign * satang,
        });
      }
    }
  }

  let owedToMeSatang = 0;
  let iOweSatang = 0;
  const byFriend: DormFriendDebt[] = [];

  for (const entry of byFriendMap.values()) {
    if (entry.netSatang === 0) {
      continue;
    }
    if (entry.netSatang > 0) {
      owedToMeSatang += entry.netSatang;
    } else {
      iOweSatang += Math.abs(entry.netSatang);
    }
    byFriend.push({
      friendId: entry.friendId,
      friendName: entry.friendName,
      promptpayNumber: entry.promptpayNumber,
      netAmount: entry.netSatang / 100,
    });
  }

  byFriend.sort((a, b) => Math.abs(b.netAmount) - Math.abs(a.netAmount));

  return {
    owedToMeTotal: owedToMeSatang / 100,
    iOweTotal: iOweSatang / 100,
    byFriend,
  };
}

/** Build a Thai summary text suitable for pasting into LINE chat. */
export function buildLineDebtSummary(
  byFriend: Array<{
    friendName: string;
    promptpayNumber: string | null;
    netAmount: number;
  }>
): string {
  const pending = byFriend.filter((item) => Math.round(item.netAmount * 100) !== 0);
  if (pending.length === 0) {
    return 'ตอนนี้ไม่มียอดค้างชำระในหอพักแล้ว เคลียร์ครบทุกคน!';
  }

  const owedToMe = pending.filter((item) => item.netAmount > 0);
  const iOwe = pending.filter((item) => item.netAmount < 0);

  const lines: string[] = ['สรุปยอดหารบิลหอพัก'];

  if (owedToMe.length > 0) {
    lines.push('', 'เพื่อนที่ต้องโอนคืนเรา:');
    for (const item of owedToMe) {
      const promptpaySuffix = item.promptpayNumber
        ? ` (PromptPay: ${item.promptpayNumber})`
        : '';
      lines.push(`- ${item.friendName}: ${formatBaht(item.netAmount)}${promptpaySuffix}`);
    }
  }

  if (iOwe.length > 0) {
    lines.push('', 'ยอดที่เราต้องโอนคืนเพื่อน:');
    for (const item of iOwe) {
      const promptpaySuffix = item.promptpayNumber
        ? ` (PromptPay: ${item.promptpayNumber})`
        : '';
      lines.push(
        `- ${item.friendName}: ${formatBaht(Math.abs(item.netAmount))}${promptpaySuffix}`
      );
    }
  }

  return lines.join('\n');
}

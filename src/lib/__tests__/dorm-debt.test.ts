import { describe, expect, it } from 'bun:test';
import {
  buildLineDebtSummary,
  summarizeDormDebts,
  type DormBillSummaryInput,
} from '../dorm-debt';

describe('dorm-debt', () => {
  describe('summarizeDormDebts', () => {
    it('computes positive netAmount when friend owes me and negative netAmount when I owe friend', () => {
      const bills: DormBillSummaryInput[] = [
        {
          id: 'bill-1',
          title: 'ค่าไฟหอ',
          paidByMe: true,
          shares: [
            {
              friendId: 'f1',
              amount: 450,
              isSettled: false,
              friend: { id: 'f1', name: 'ต้น', promptpayNumber: '0812345678' },
            },
          ],
        },
        {
          id: 'bill-2',
          title: 'หมูกระทะ',
          paidByMe: false,
          shares: [
            {
              friendId: 'f2',
              amount: 220,
              isSettled: false,
              friend: { id: 'f2', name: 'มิ้น', promptpayNumber: '0899998888' },
            },
          ],
        },
      ];

      const summary = summarizeDormDebts(bills);
      expect(summary.owedToMeTotal).toBe(450);
      expect(summary.iOweTotal).toBe(220);
      expect(summary.byFriend).toEqual([
        {
          friendId: 'f1',
          friendName: 'ต้น',
          promptpayNumber: '0812345678',
          netAmount: 450,
        },
        {
          friendId: 'f2',
          friendName: 'มิ้น',
          promptpayNumber: '0899998888',
          netAmount: -220,
        },
      ]);
    });

    it('ignores settled shares', () => {
      const bills: DormBillSummaryInput[] = [
        {
          id: 'bill-1',
          title: 'ค่าน้ำ',
          paidByMe: true,
          shares: [
            {
              friendId: 'f1',
              amount: 100,
              isSettled: true,
              friend: { id: 'f1', name: 'ต้น', promptpayNumber: null },
            },
            {
              friendId: 'f2',
              amount: 150,
              isSettled: false,
              friend: { id: 'f2', name: 'บีม', promptpayNumber: '0822223333' },
            },
          ],
        },
      ];

      const summary = summarizeDormDebts(bills);
      expect(summary.owedToMeTotal).toBe(150);
      expect(summary.iOweTotal).toBe(0);
      expect(summary.byFriend).toEqual([
        {
          friendId: 'f2',
          friendName: 'บีม',
          promptpayNumber: '0822223333',
          netAmount: 150,
        },
      ]);
    });

    it('nets multiple unsettled bills with the same friend using satang-exact arithmetic', () => {
      const bills: DormBillSummaryInput[] = [
        {
          id: 'b1',
          title: 'น้ำดื่ม 1',
          paidByMe: true,
          shares: [
            {
              friendId: 'f1',
              amount: 0.1,
              isSettled: false,
              friend: { id: 'f1', name: 'เจ', promptpayNumber: null },
            },
          ],
        },
        {
          id: 'b2',
          title: 'น้ำดื่ม 2',
          paidByMe: true,
          shares: [
            {
              friendId: 'f1',
              amount: 0.2,
              isSettled: false,
              friend: { id: 'f1', name: 'เจ', promptpayNumber: null },
            },
          ],
        },
        {
          id: 'b3',
          title: 'ค่าเน็ต',
          paidByMe: true,
          shares: [
            {
              friendId: 'f2',
              amount: 33.34,
              isSettled: false,
              friend: { id: 'f2', name: 'มิ้น', promptpayNumber: '0891112222' },
            },
          ],
        },
        {
          id: 'b4',
          title: 'ขนม',
          paidByMe: false,
          shares: [
            {
              friendId: 'f2',
              amount: 10.14,
              isSettled: false,
              friend: { id: 'f2', name: 'มิ้น', promptpayNumber: '0891112222' },
            },
          ],
        },
      ];

      const summary = summarizeDormDebts(bills);
      expect(summary.byFriend).toEqual([
        {
          friendId: 'f2',
          friendName: 'มิ้น',
          promptpayNumber: '0891112222',
          netAmount: 23.2,
        },
        {
          friendId: 'f1',
          friendName: 'เจ',
          promptpayNumber: null,
          netAmount: 0.3,
        },
      ]);
      expect(summary.owedToMeTotal).toBe(23.5);
      expect(summary.iOweTotal).toBe(0);
    });

    it('omits friends whose net amount is 0 and sorts by Math.abs(netAmount) descending', () => {
      const bills: DormBillSummaryInput[] = [
        {
          id: 'b1',
          title: 'บิล 1',
          paidByMe: true,
          shares: [
            {
              friendId: 'f-even',
              amount: 120,
              isSettled: false,
              friend: { id: 'f-even', name: 'เอก', promptpayNumber: null },
            },
            {
              friendId: 'f-small',
              amount: 50,
              isSettled: false,
              friend: { id: 'f-small', name: 'บี', promptpayNumber: null },
            },
          ],
        },
        {
          id: 'b2',
          title: 'บิล 2',
          paidByMe: false,
          shares: [
            {
              friendId: 'f-even',
              amount: 120,
              isSettled: false,
              friend: { id: 'f-even', name: 'เอก', promptpayNumber: null },
            },
          ],
        },
        {
          id: 'b3',
          title: 'บิล 3',
          paidByMe: false,
          shares: [
            {
              friendId: 'f-large',
              amount: 300,
              isSettled: false,
              friend: { id: 'f-large', name: 'ซี', promptpayNumber: '0800001111' },
            },
          ],
        },
      ];

      const summary = summarizeDormDebts(bills);
      expect(summary.owedToMeTotal).toBe(50);
      expect(summary.iOweTotal).toBe(300);
      expect(summary.byFriend).toEqual([
        {
          friendId: 'f-large',
          friendName: 'ซี',
          promptpayNumber: '0800001111',
          netAmount: -300,
        },
        {
          friendId: 'f-small',
          friendName: 'บี',
          promptpayNumber: null,
          netAmount: 50,
        },
      ]);
    });
  });

  describe('buildLineDebtSummary', () => {
    it('returns a friendly Thai message when there are no pending debts', () => {
      const message = buildLineDebtSummary([]);
      expect(message).toContain('ไม่มียอดค้างชำระ');
    });

    it('formats Thai summary separating owedToMe and iOwe with Baht amounts and PromptPay numbers', () => {
      const message = buildLineDebtSummary([
        { friendName: 'ต้น', promptpayNumber: '0812345678', netAmount: 450.5 },
        { friendName: 'มิ้น', promptpayNumber: '0899998888', netAmount: -220 },
        { friendName: 'เจ', promptpayNumber: null, netAmount: 50 },
      ]);

      expect(message).toContain('เพื่อนที่ต้องโอนคืนเรา');
      expect(message).toContain('ยอดที่เราต้องโอนคืนเพื่อน');
      expect(message).toContain('ต้น');
      expect(message).toContain('450.50');
      expect(message).toContain('PromptPay: 0812345678');
      expect(message).toContain('มิ้น');
      expect(message).toContain('220');
      expect(message).toContain('PromptPay: 0899998888');
      expect(message).toContain('เจ');
      expect(message).toContain('฿');
    });
  });
});

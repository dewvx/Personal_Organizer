import api from './api';
import {
  ApiResponse,
  DormDailyBudget,
  DormFriend,
  DormBill,
  DormDebtSummary,
} from '../types';

export const DormService = {
  // Phase 1
  async getDailyBudget(date?: string): Promise<DormDailyBudget> {
    const params = date ? { date } : {};
    const res = await api.get<ApiResponse<DormDailyBudget>>('/dorm/daily-budget', { params });
    return res.data.data;
  },

  // Phase 2: Debt Summary
  async getDebtSummary(): Promise<DormDebtSummary> {
    const res = await api.get<ApiResponse<DormDebtSummary>>('/dorm/debt-summary');
    return res.data.data;
  },

  // Phase 2: Friends
  async getFriends(params?: { is_archived?: boolean | string }): Promise<DormFriend[]> {
    const res = await api.get<ApiResponse<DormFriend[]>>('/dorm/friends', { params });
    return res.data.data;
  },

  async createFriend(data: Partial<DormFriend>): Promise<DormFriend> {
    const res = await api.post<ApiResponse<DormFriend>>('/dorm/friends', data);
    return res.data.data;
  },

  async updateFriend(id: number, data: Partial<DormFriend>): Promise<DormFriend> {
    const res = await api.patch<ApiResponse<DormFriend>>(`/dorm/friends/${id}`, data);
    return res.data.data;
  },

  async deleteFriend(id: number): Promise<{ id: number }> {
    const res = await api.delete<ApiResponse<{ id: number }>>(`/dorm/friends/${id}`);
    return res.data.data;
  },

  // Phase 2: Bills & Splits
  async getBills(params?: {
    friend_id?: number;
    is_settled?: boolean | string;
    start_date?: string;
    end_date?: string;
  }): Promise<DormBill[]> {
    const res = await api.get<ApiResponse<DormBill[]>>('/dorm/bills', { params });
    return res.data.data;
  },

  async getBillById(id: number): Promise<DormBill> {
    const res = await api.get<ApiResponse<DormBill>>(`/dorm/bills/${id}`);
    return res.data.data;
  },

  async createBill(data: {
    title: string;
    total_amount: number;
    paid_by_me?: boolean;
    payer_friend_id?: number | null;
    wallet_id?: number | null;
    bill_date?: string;
    split_type?: 'equal' | 'custom';
    note?: string | null;
    shares: Array<{ friend_id: number; amount: number }>;
    deduct_wallet?: boolean;
  }): Promise<DormBill> {
    const res = await api.post<ApiResponse<DormBill>>('/dorm/bills', data);
    return res.data.data;
  },

  async deleteBill(id: number): Promise<{ id: number }> {
    const res = await api.delete<ApiResponse<{ id: number }>>(`/dorm/bills/${id}`);
    return res.data.data;
  },

  // Phase 2: Shares Settle
  async settleShare(
    shareId: number,
    data?: { settled_wallet_id?: number | null; create_transaction?: boolean }
  ): Promise<{ success: boolean; share_id: number; is_settled: boolean }> {
    const res = await api.post<ApiResponse<{ success: boolean; share_id: number; is_settled: boolean }>>(
      `/dorm/shares/${shareId}/settle`,
      data || {}
    );
    return res.data.data;
  },

  async unsettleShare(shareId: number): Promise<{ id: number; is_settled: boolean }> {
    const res = await api.post<ApiResponse<{ id: number; is_settled: boolean }>>(
      `/dorm/shares/${shareId}/unsettle`
    );
    return res.data.data;
  },
};

import api from './api';
import { ApiResponse, AppSettings } from '../types';

export const SettingService = {
  async getSettings(): Promise<AppSettings> {
    const res = await api.get<ApiResponse<AppSettings>>('/settings');
    return res.data.data;
  },

  async updateSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
    const res = await api.patch<ApiResponse<AppSettings>>('/settings', updates);
    return res.data.data;
  },
};

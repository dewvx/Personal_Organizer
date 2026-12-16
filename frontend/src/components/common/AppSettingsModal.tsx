import React, { useState, useEffect } from 'react';
import { X, Building2, Save, Wallet as WalletIcon, Coins, Check, Sliders } from 'lucide-react';
import { AppSettings, Wallet } from '../../types';
import { SettingService } from '../../services/settingService';
import { FinanceService } from '../../services/financeService';
import { Button } from './Button';
import { useToast } from '../../context/ToastContext';

interface AppSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsUpdated?: (settings: AppSettings) => void;
}

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  isOpen,
  onClose,
  onSettingsUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dormEnabled, setDormEnabled] = useState(false);
  const [budgetSource, setBudgetSource] = useState<'wallets' | 'allowance'>('wallets');
  const [monthlyAllowance, setMonthlyAllowance] = useState('');
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [selectedWalletIds, setSelectedWalletIds] = useState<number[]>([]);
  const { showToast } = useToast();

  useEffect(() => {
    if (!isOpen) return;

    const loadData = async () => {
      try {
        setLoading(true);
        const [settings, walletList] = await Promise.all([
          SettingService.getSettings(),
          FinanceService.getWallets({ is_archived: false }).catch(() => []),
        ]);

        setDormEnabled(settings.dorm_mode_enabled === 'true');
        setBudgetSource(settings.dorm_budget_source === 'allowance' ? 'allowance' : 'wallets');
        setMonthlyAllowance(settings.dorm_monthly_allowance || '');

        setWallets(walletList);

        if (settings.dorm_selected_wallets) {
          const ids = settings.dorm_selected_wallets
            .split(',')
            .map(id => parseInt(id.trim(), 10))
            .filter(id => !isNaN(id));
          setSelectedWalletIds(ids);
        } else {
          // Default to all non-credit wallets
          const nonCredit = walletList.filter(w => w.type !== 'credit_card').map(w => w.id);
          setSelectedWalletIds(nonCredit);
        }
      } catch (err) {
        console.error(err);
        showToast('ไม่สามารถโหลดการตั้งค่าได้', 'error');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleWallet = (walletId: number) => {
    setSelectedWalletIds(prev =>
      prev.includes(walletId) ? prev.filter(id => id !== walletId) : [...prev, walletId]
    );
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const updates: Partial<AppSettings> = {
        dorm_mode_enabled: dormEnabled ? 'true' : 'false',
        dorm_budget_source: budgetSource,
        dorm_monthly_allowance: monthlyAllowance,
        dorm_selected_wallets: selectedWalletIds.join(','),
      };

      const res = await SettingService.updateSettings(updates);
      showToast('บันทึกการตั้งค่าเรียบร้อยแล้ว');
      if (onSettingsUpdated) {
        onSettingsUpdated(res);
      }
      onClose();
    } catch (err) {
      console.error(err);
      showToast('บันทึกการตั้งค่าไม่สำเร็จ', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl transition-all animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                ตั้งค่าระบบ (App Settings)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ปรับแต่งโหมดการใช้งานและงบประมาณ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">กำลังโหลดการตั้งค่า...</p>
            </div>
          ) : (
            <>
              {/* Dorm Mode Toggle Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      โหมดหอพัก (Dorm Mode)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      เปิดใช้งานแท็บหอพัก และตัวช่วยคำนวณงบ "วันนี้ใช้ได้อีกเท่าไหร่" ป้องกันเงินหมดก่อนสิ้นเดือน
                    </p>
                  </div>
                </div>

                <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={dormEnabled}
                    onChange={(e) => setDormEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* Sub-settings if Dorm Mode is enabled */}
              {dormEnabled && (
                <div className="space-y-4 pl-2 pr-1 border-l-2 border-indigo-500/30">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-2">
                      แหล่งที่มาของเงินเพื่อคำนวณงบรายวัน:
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setBudgetSource('wallets')}
                        className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                          budgetSource === 'wallets'
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs">
                          <WalletIcon className="w-3.5 h-3.5 text-indigo-500" />
                          <span>ยอดในกระเป๋าจริง</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          คำนวณจากยอดคงเหลือในกระเป๋าที่เลือก
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setBudgetSource('allowance')}
                        className={`p-3 rounded-xl border text-left flex flex-col gap-1 transition-all ${
                          budgetSource === 'allowance'
                            ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/40 text-indigo-900 dark:text-indigo-200 ring-1 ring-indigo-500'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs">
                          <Coins className="w-3.5 h-3.5 text-amber-500" />
                          <span>เงินก้อนรายเดือน</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          กำหนดงบที่ได้จากทางบ้านต่อเดือน
                        </p>
                      </button>
                    </div>
                  </div>

                  {budgetSource === 'allowance' ? (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                        งบประมาณเงินก้อนต่อเดือน (บาท):
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        value={monthlyAllowance}
                        onChange={(e) => setMonthlyAllowance(e.target.value)}
                        placeholder="เช่น 6000"
                        className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        เลือกกระเป๋าเงินที่นำมาคำนวณงบรายวัน:
                      </label>
                      {wallets.length === 0 ? (
                        <p className="text-xs text-slate-400">ไม่พบกระเป๋าเงินในระบบ</p>
                      ) : (
                        <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {wallets.map((w) => {
                            const isChecked = selectedWalletIds.includes(w.id);
                            return (
                              <button
                                key={w.id}
                                type="button"
                                onClick={() => handleToggleWallet(w.id)}
                                className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-xs transition-colors ${
                                  isChecked
                                    ? 'border-indigo-500/50 bg-indigo-50/30 dark:bg-indigo-950/20 text-slate-900 dark:text-slate-100'
                                    : 'border-slate-200 dark:border-slate-700/60 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-3 h-3 rounded-full flex-shrink-0"
                                    style={{ backgroundColor: w.color || '#6366F1' }}
                                  />
                                  <span className="font-medium">{w.name}</span>
                                  <span className="text-[10px] text-slate-400">
                                    (฿{Number(w.balance).toLocaleString()})
                                  </span>
                                </div>
                                <div
                                  className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                                    isChecked
                                      ? 'bg-indigo-600 border-indigo-600 text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-end gap-3">
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            ยกเลิก
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || loading}
            className="flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

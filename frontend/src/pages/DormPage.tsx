import React, { useState, useEffect } from 'react';
import {
  Building2,
  Wallet,
  Calendar,
  Sparkles,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Coins,
  ArrowRight,
  TrendingUp,
  Receipt,
  Users,
  Utensils,
  Plus,
  Share2,
  Copy,
  Trash2,
  Phone,
  CreditCard,
  Check,
  RotateCcw,
  UserPlus,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import {
  DormDailyBudget,
  AppSettings,
  DormFriend,
  DormBill,
  DormDebtSummary,
} from '../types';
import { DormService } from '../services/dormService';
import { SettingService } from '../services/settingService';
import { formatCurrency } from '../utils/formatters';
import { Button } from '../components/common/Button';
import { AppSettingsModal } from '../components/common/AppSettingsModal';
import { FriendFormModal } from '../components/dorm/FriendFormModal';
import { SplitBillModal } from '../components/dorm/SplitBillModal';
import { useToast } from '../context/ToastContext';

interface DormPageProps {
  onOpenQuickCapture?: () => void;
  onNavigateTab: (tab: string) => void;
}

export const DormPage: React.FC<DormPageProps> = ({ onNavigateTab }) => {
  const [activeSubTab, setActiveSubTab] = useState<'budget' | 'debts' | 'utilities' | 'supplies'>('budget');
  const [budgetData, setBudgetData] = useState<DormDailyBudget | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Phase 2: Debts state
  const [friends, setFriends] = useState<DormFriend[]>([]);
  const [bills, setBills] = useState<DormBill[]>([]);
  const [debtSummary, setDebtSummary] = useState<DormDebtSummary | null>(null);
  const [debtsSubView, setDebtsSubView] = useState<'bills' | 'friends'>('bills');
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [isFriendModalOpen, setIsFriendModalOpen] = useState(false);
  const [editingFriend, setEditingFriend] = useState<DormFriend | null>(null);
  const [settlingShareId, setSettlingShareId] = useState<number | null>(null);

  const { showToast } = useToast();

  const loadData = async () => {
    try {
      setLoading(true);
      const [budgetRes, settingsRes, friendsRes, billsRes, debtSummaryRes] = await Promise.all([
        DormService.getDailyBudget(),
        SettingService.getSettings().catch(() => ({})),
        DormService.getFriends().catch(() => []),
        DormService.getBills().catch(() => []),
        DormService.getDebtSummary().catch(() => null),
      ]);
      setBudgetData(budgetRes);
      setSettings(settingsRes);
      setFriends(friendsRes);
      setBills(billsRes);
      setDebtSummary(debtSummaryRes);
    } catch (err: any) {
      console.error(err);
      showToast('ไม่สามารถโหลดข้อมูลโหมดหอพักได้', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSettingsUpdated = (newSettings: AppSettings) => {
    setSettings(newSettings);
    loadData();
  };

  // Phase 2 Settle / Unsettle
  const handleSettleShare = async (shareId: number) => {
    try {
      setSettlingShareId(shareId);
      await DormService.settleShare(shareId);
      showToast('เคลียร์ยอดเงินเรียบร้อยแล้ว');
      // Reload debts data
      const [updatedBills, updatedSummary, updatedFriends] = await Promise.all([
        DormService.getBills(),
        DormService.getDebtSummary(),
        DormService.getFriends(),
      ]);
      setBills(updatedBills);
      setDebtSummary(updatedSummary);
      setFriends(updatedFriends);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'เคลียร์ยอดไม่สำเร็จ', 'error');
    } finally {
      setSettlingShareId(null);
    }
  };

  const handleUnsettleShare = async (shareId: number) => {
    try {
      setSettlingShareId(shareId);
      await DormService.unsettleShare(shareId);
      showToast('ยกเลิกการเคลียร์ยอดแล้ว');
      const [updatedBills, updatedSummary, updatedFriends] = await Promise.all([
        DormService.getBills(),
        DormService.getDebtSummary(),
        DormService.getFriends(),
      ]);
      setBills(updatedBills);
      setDebtSummary(updatedSummary);
      setFriends(updatedFriends);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'เกิดข้อผิดพลาด', 'error');
    } finally {
      setSettlingShareId(null);
    }
  };

  const handleDeleteBill = async (billId: number) => {
    if (!window.confirm('คุณต้องการลบรายการบิลนี้ใช่หรือไม่?')) return;
    try {
      await DormService.deleteBill(billId);
      showToast('ลบรายการบิลเรียบร้อยแล้ว');
      const [updatedBills, updatedSummary, updatedFriends] = await Promise.all([
        DormService.getBills(),
        DormService.getDebtSummary(),
        DormService.getFriends(),
      ]);
      setBills(updatedBills);
      setDebtSummary(updatedSummary);
      setFriends(updatedFriends);
    } catch (err) {
      showToast('ไม่สามารถลบรายการได้', 'error');
    }
  };

  // LINE Share Helper
  const generateLineShareText = (bill: DormBill) => {
    let text = `📢 สรุปยอดหารค่าใช้จ่าย: ${bill.title}\n`;
    text += `📅 วันที่: ${bill.bill_date}\n`;
    text += `💰 ยอดรวมทั้งสิ้น: ฿${bill.total_amount.toLocaleString()}\n\n`;

    text += `ผู้ร่วมหารและยอดที่ต้องโอน:\n`;
    bill.shares.forEach((s) => {
      text += `- ${s.friend_name}: ฿${s.amount.toLocaleString()} ${s.is_settled ? '(จ่ายแล้ว ✓)' : '(ค้างชำระ)'}\n`;
    });

    text += `\nขอบคุณมากครับ/ค่ะ! 🙏✨`;
    return text;
  };

  const handleShareLine = (bill: DormBill) => {
    const text = generateLineShareText(bill);
    const lineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(text)}`;
    window.open(lineUrl, '_blank');
  };

  const handleCopyShareText = async (bill: DormBill) => {
    const text = generateLineShareText(bill);
    await navigator.clipboard.writeText(text);
    showToast('คัดลอกข้อความสรุปยอดเรียบร้อยแล้ว');
  };

  const statusConfig = {
    safe: {
      badge: 'การเงินปลอดภัย',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      heroBg: 'from-emerald-500/10 via-teal-500/5 to-transparent',
      icon: CheckCircle2,
      tip: 'ยอดใช้วันนี้อยู่ในเกณฑ์ดี ใช้ชีวิตตามปกติได้เลย!',
    },
    warning: {
      badge: 'ใกล้แตะเพดานงบ',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      textClass: 'text-amber-600 dark:text-amber-400',
      heroBg: 'from-amber-500/10 via-orange-500/5 to-transparent',
      icon: AlertTriangle,
      tip: 'วันนี้เหลือเงินใช้ได้อีกไม่มาก พยายามเน้นอาหารราคาประหยัดนะ',
    },
    exceeded: {
      badge: 'ใช้วันนี้เกินโควตาแล้ว',
      badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-200 dark:border-rose-800',
      textClass: 'text-rose-600 dark:text-rose-400',
      heroBg: 'from-rose-500/10 via-pink-500/5 to-transparent',
      icon: AlertCircle,
      tip: 'วันนี้ใช้เกินงบไปแล้ว ยอดที่เกินจะถูกเฉลี่ยไปหักออกจากวันถัดไปในเดือนนี้',
    },
  }[budgetData?.status || 'safe'];

  const StatusIcon = statusConfig.icon;

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Top Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0 shadow-sm">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
                โหมดหอพัก (Dorm Mode)
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                ACTIVE
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              จัดการงบประมาณรายวัน หารเงิน และค่าใช้จ่ายของคนอยู่หอพัก
            </p>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center gap-2 text-xs"
          >
            <Sliders className="w-4 h-4 text-slate-500" />
            <span>ตั้งค่าโหมดหอพัก</span>
          </Button>
        </div>
      </div>

      {/* Sub-tab Navigation */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <button
          onClick={() => setActiveSubTab('budget')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap ${
            activeSubTab === 'budget'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200 dark:shadow-none'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Coins className="w-4 h-4" />
          <span>การเงิน & งบประจำวัน</span>
        </button>

        <button
          onClick={() => setActiveSubTab('debts')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap ${
            activeSubTab === 'debts'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200 dark:shadow-none'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>หารเงิน & บิลเพื่อน</span>
        </button>

        <button
          onClick={() => setActiveSubTab('utilities')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold transition-all whitespace-nowrap ${
            activeSubTab === 'utilities'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>ค่าน้ำ-ค่าไฟ</span>
          <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded-full">
            Phase 3
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('supplies')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold transition-all whitespace-nowrap ${
            activeSubTab === 'supplies'
              ? 'bg-indigo-600 text-white shadow-md'
              : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Utensils className="w-4 h-4" />
          <span>ของใช้ & ครัว</span>
          <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 px-1.5 py-0.2 rounded-full">
            Phase 4
          </span>
        </button>
      </div>

      {/* SubTab 1: Budget & Allowance Content */}
      {activeSubTab === 'budget' && (
        <div className="space-y-6">
          {loading ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 flex flex-col items-center justify-center text-slate-400 gap-3">
              <div className="w-7 h-7 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">กำลังคำนวณงบประมาณประจำวัน...</p>
            </div>
          ) : budgetData ? (
            <>
              {/* Hero KPI Card */}
              <div
                className={`bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden bg-gradient-to-b ${statusConfig.heroBg}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                  <div>
                    <span className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      DAILY ALLOWANCE
                    </span>
                    <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                      งบประมาณที่ใช้ได้สำหรับวันนี้
                    </h2>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto ${statusConfig.badgeClass}`}
                  >
                    <StatusIcon className="w-4 h-4" />
                    <span>{statusConfig.badge}</span>
                  </div>
                </div>

                {/* Big Number */}
                <div className="flex items-baseline gap-3 mb-4">
                  <span className={`text-4xl sm:text-5xl font-black tracking-tight ${statusConfig.textClass}`}>
                    {budgetData.remaining_today < 0 ? '-' : ''}
                    {formatCurrency(Math.abs(budgetData.remaining_today))}
                  </span>
                  <div className="flex flex-col">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      จากโควตาเฉลี่ย ฿{Math.round(budgetData.daily_quota).toLocaleString()} / วัน
                    </span>
                    <span className="text-[11px] text-slate-400">
                      (วันนี้ใช้ไปแล้ว ฿{Number(budgetData.spent_today).toLocaleString()})
                    </span>
                  </div>
                </div>

                {/* Spending Progress Bar */}
                <div className="space-y-1.5 mb-6">
                  <div className="flex justify-between text-xs text-slate-500 font-medium">
                    <span>ใช้ไปแล้ว {Math.round(budgetData.daily_quota > 0 ? (budgetData.spent_today / budgetData.daily_quota) * 100 : 0)}% ของโควตาวันนี้</span>
                    <span>เหลือ {budgetData.remaining_days} วันในเดือนนี้</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-3 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        budgetData.status === 'exceeded'
                          ? 'bg-rose-500'
                          : budgetData.status === 'warning'
                          ? 'bg-amber-500'
                          : 'bg-indigo-600'
                      }`}
                      style={{
                        width: `${
                          budgetData.daily_quota > 0
                            ? Math.min(100, Math.round((budgetData.spent_today / budgetData.daily_quota) * 100))
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Tip Pill */}
                <div className="bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl p-3 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-500 flex-shrink-0" />
                  <span>{statusConfig.tip}</span>
                </div>
              </div>

              {/* 3 Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
                  <div className="flex items-center gap-2.5 text-indigo-600 dark:text-indigo-400 mb-2">
                    <Wallet className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      เงินกองทุนที่เหลือ
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
                    ฿{Number(budgetData.total_funds).toLocaleString()}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    {budgetData.budget_source === 'allowance'
                      ? 'คำนวณจากงบเงินก้อนรายเดือน'
                      : 'ยอดรวมจากกระเป๋าเงินที่เลือก'}
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
                  <div className="flex items-center gap-2.5 text-amber-500 mb-2">
                    <Calendar className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      จำนวนวันที่เหลือ
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
                    {budgetData.remaining_days} วัน
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    วันที่ {budgetData.current_day} จากทั้งหมด {budgetData.total_days_in_month} วันในเดือนนี้
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
                  <div className="flex items-center gap-2.5 text-teal-600 dark:text-teal-400 mb-2">
                    <TrendingUp className="w-4 h-4" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      สิ้นเดือนคาดว่าจะเหลือ
                    </span>
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
                    ฿{Number(budgetData.projected_remaining).toLocaleString()}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    ถ้าคุมรายจ่ายเฉลี่ยไม่เกิน ฿{Math.round(budgetData.daily_quota)} ทุกวัน
                  </p>
                </div>
              </div>

              {/* Action shortcuts */}
              <div className="bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center flex-shrink-0">
                    <Coins className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      บันทึกรายจ่ายมื้อนี้แบบด่วน 3 วินาที
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      พิมพ์ "ค่าข้าว 50 @เงินสด" ใน Quick Capture เพื่อบันทึกรายจ่ายทันที
                    </p>
                  </div>
                </div>

                <Button
                  onClick={() => onNavigateTab('finance')}
                  className="w-full sm:w-auto flex items-center justify-center gap-2"
                >
                  <span>ดูกระเป๋าเงินทั้งหมด</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* SubTab 2: Debts & Bill Splitting (Phase 2) */}
      {activeSubTab === 'debts' && (
        <div className="space-y-6">
          {/* Debt Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-bold uppercase mb-1">
                <ArrowDownLeft className="w-4 h-4" />
                <span>เพื่อนค้างคุณ (ค้างรับ)</span>
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {formatCurrency(debtSummary?.total_owed_to_me || 0)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">ยอดที่คุณออกให้เพื่อนก่อน</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2 text-amber-500 text-xs font-bold uppercase mb-1">
                <ArrowUpRight className="w-4 h-4" />
                <span>คุณค้างเพื่อน (ค้างจ่าย)</span>
              </div>
              <div className="text-2xl font-black text-amber-500">
                {formatCurrency(debtSummary?.total_i_owe || 0)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">ยอดที่เพื่อนออกให้คุณก่อน</p>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase mb-1">
                <Coins className="w-4 h-4" />
                <span>ยอดสุทธิ (Net Balance)</span>
              </div>
              <div
                className={`text-2xl font-black ${
                  (debtSummary?.net_balance || 0) >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatCurrency(debtSummary?.net_balance || 0)}
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {(debtSummary?.net_balance || 0) >= 0 ? 'คุณมีสิทธิ์รับเงินคืนสุทธิ' : 'คุณต้องโอนคืนเพื่อนสุทธิ'}
              </p>
            </div>
          </div>

          {/* Action Header & Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl self-start">
              <button
                onClick={() => setDebtsSubView('bills')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  debtsSubView === 'bills'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                รายการบิล ({bills.length})
              </button>
              <button
                onClick={() => setDebtsSubView('friends')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  debtsSubView === 'friends'
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                รายชื่อเพื่อน ({friends.length})
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingFriend(null);
                  setIsFriendModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs"
              >
                <UserPlus className="w-3.5 h-3.5 text-slate-500" />
                <span>เพิ่มเพื่อน</span>
              </Button>

              <Button
                size="sm"
                onClick={() => setIsSplitModalOpen(true)}
                className="flex items-center gap-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>หารเงินมื้อใหม่</span>
              </Button>
            </div>
          </div>

          {/* View 1: Bills List */}
          {debtsSubView === 'bills' && (
            <div className="space-y-4">
              {bills.length === 0 ? (
                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                    <Receipt className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    ยังไม่มีรายการหารเงิน
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    กดปุ่ม "หารเงินมื้อใหม่" ด้านบนเพื่อบันทึกบิลค่าอาหาร หรือค่าของที่ซื้อเข้าห้องร่วมกัน
                  </p>
                  <Button size="sm" onClick={() => setIsSplitModalOpen(true)}>
                    + สร้างรายการหารเงินแรก
                  </Button>
                </div>
              ) : (
                bills.map((bill) => {
                  const allSettled = bill.shares.every((s) => s.is_settled);
                  return (
                    <div
                      key={bill.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4 transition-all"
                    >
                      {/* Bill Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                            <Receipt className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                {bill.title}
                              </h3>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  allSettled
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                                }`}
                              >
                                {allSettled ? 'เคลียร์ครบแล้ว' : 'มียอดค้างชำระ'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                              <span>วันที่ {bill.bill_date}</span>
                              <span>•</span>
                              <span>
                                {bill.paid_by_me ? '🙋 คุณออกเงินก่อน' : `🤝 ${bill.payer_friend_name || 'เพื่อน'} ออกให้ก่อน`}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Total Amount & Action buttons */}
                        <div className="flex items-center justify-between sm:justify-end gap-3">
                          <div className="text-right">
                            <span className="text-xs text-slate-400 block">ยอดรวมทั้งสิ้น</span>
                            <span className="text-xl font-black text-slate-900 dark:text-slate-100">
                              {formatCurrency(bill.total_amount)}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleShareLine(bill)}
                              title="แชร์สรุปยอดเข้า LINE"
                              className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 transition-colors"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleCopyShareText(bill)}
                              title="คัดลอกข้อความสรุปยอด"
                              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteBill(bill.id)}
                              title="ลบรายการบิล"
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Shares List */}
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                          ส่วนแบ่งรายบุคคล:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {bill.shares.map((share) => (
                            <div
                              key={share.id}
                              className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                                share.is_settled
                                  ? 'bg-slate-50/70 dark:bg-slate-800/30 border-slate-200/50 dark:border-slate-800'
                                  : 'bg-white dark:bg-slate-800/80 border-indigo-100 dark:border-indigo-900/40 shadow-xs'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                <div
                                  className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                                    share.is_settled
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600'
                                      : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600'
                                  }`}
                                >
                                  {share.friend_nickname?.[0] || share.friend_name?.[0] || 'F'}
                                </div>
                                <div className="truncate">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block truncate">
                                    {share.friend_name} {share.friend_nickname ? `(${share.friend_nickname})` : ''}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    ยอด: <strong>฿{share.amount.toLocaleString()}</strong>
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                {share.is_settled ? (
                                  <button
                                    onClick={() => handleUnsettleShare(share.id)}
                                    disabled={settlingShareId === share.id}
                                    title="กดเพื่อยกเลิกการเคลียร์ยอด"
                                    className="flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-xl hover:bg-emerald-100"
                                  >
                                    <Check className="w-3 h-3 stroke-[3]" />
                                    <span>จ่ายแล้ว</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleSettleShare(share.id)}
                                    disabled={settlingShareId === share.id}
                                    className="flex items-center gap-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 rounded-xl shadow-xs transition-all active:scale-95"
                                  >
                                    <span>เคลียร์ยอด</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* View 2: Friends List */}
          {debtsSubView === 'friends' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {friends.length === 0 ? (
                <div className="col-span-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    ยังไม่มีรายชื่อเพื่อนในระบบ
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    เพิ่มรายชื่อเพื่อนร่วมห้องหรือกลุ่มเพื่อนเพื่อเริ่มหารค่าใช้จ่ายด้วยกัน
                  </p>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingFriend(null);
                      setIsFriendModalOpen(true);
                    }}
                  >
                    + เพิ่มเพื่อนคนแรก
                  </Button>
                </div>
              ) : (
                friends.map((f) => {
                  const net = f.net_balance;
                  return (
                    <div
                      key={f.id}
                      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-3 flex flex-col justify-between"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-black text-sm flex items-center justify-center flex-shrink-0">
                            {f.nickname?.[0] || f.name[0]}
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {f.name} {f.nickname ? `(${f.nickname})` : ''}
                            </h4>
                            {f.promptpay_number && (
                              <p className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <CreditCard className="w-3 h-3 text-indigo-500" />
                                <span>พร้อมเพย์: {f.promptpay_number}</span>
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            setEditingFriend(f);
                            setIsFriendModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs"
                        >
                          แก้ไข
                        </button>
                      </div>

                      {/* Debt Badge */}
                      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                        <span className="text-xs text-slate-500 dark:text-slate-400">สถานะหนี้สุทธิ:</span>
                        <span
                          className={`text-sm font-black ${
                            net > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : net < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {net > 0
                            ? `ค้างคุณ ฿${net.toLocaleString()}`
                            : net < 0
                            ? `คุณค้าง ฿${Math.abs(net).toLocaleString()}`
                            : 'เคลียร์แล้ว ฿0'}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* SubTab 3: Utilities placeholder */}
      {activeSubTab === 'utilities' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            บิลค่าน้ำ-ค่าไฟตามมิเตอร์ (Phase 3)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            กรอกเลขมิเตอร์เดือนนี้ ระบบคำนวณหักลบกับเดือนก่อน คูณอัตราต่อหน่วย แล้วเชื่อมโยงเข้าสู่บิลจ่ายประจำอัตโนมัติ
          </p>
        </div>
      )}

      {/* SubTab 4: Supplies placeholder */}
      {activeSubTab === 'supplies' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400 flex items-center justify-center mx-auto">
            <Utensils className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            ของใช้ในห้อง & เมนูอาหาร (Phase 4)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            เช็กลิสต์ของจำเป็นติดห้อง ติ๊กส่งเข้า Shopping Mode และคำนวณต้นทุนต่อมื้อเทียบกับกินข้าวนอกบ้าน
          </p>
        </div>
      )}

      {/* Modals */}
      <AppSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSettingsUpdated={handleSettingsUpdated}
      />

      <SplitBillModal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
        friends={friends}
        onBillCreated={loadData}
        onOpenAddFriend={() => {
          setEditingFriend(null);
          setIsFriendModalOpen(true);
        }}
      />

      <FriendFormModal
        isOpen={isFriendModalOpen}
        onClose={() => setIsFriendModalOpen(false)}
        friend={editingFriend}
        onSaved={loadData}
      />
    </div>
  );
};

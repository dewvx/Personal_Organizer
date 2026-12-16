import React, { useState, useEffect } from 'react';
import { Users, ArrowRight, ArrowDownLeft, ArrowUpRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { DormDebtSummary } from '../../types';
import { DormService } from '../../services/dormService';
import { formatCurrency } from '../../utils/formatters';

interface DormDebtsWidgetProps {
  onNavigateToDebts: () => void;
}

export const DormDebtsWidget: React.FC<DormDebtsWidgetProps> = ({ onNavigateToDebts }) => {
  const [data, setData] = useState<DormDebtSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    DormService.getDebtSummary()
      .then((res) => {
        if (isMounted) setData(res);
      })
      .catch((err) => {
        console.error('Failed to load debt summary', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 animate-pulse">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3 mb-4" />
        <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-3" />
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
      </div>
    );
  }

  if (!data) return null;

  const isNetPositive = data.net_balance >= 0;

  return (
    <div className="bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
      {/* Background Accent Pill */}
      <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-teal-500/5 dark:bg-teal-500/10 rounded-full blur-xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              โหมดหอพัก: หารเงิน & หนี้สิน
            </span>
          </div>
        </div>

        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
            isNetPositive
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border-rose-200 dark:border-rose-800'
          }`}
        >
          {isNetPositive ? 'ยอดรวมค้างรับ' : 'ยอดรวมค้างจ่าย'}
        </span>
      </div>

      {/* 2 Main Counters: Owed to me vs I owe */}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div className="p-3 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/40">
          <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 text-xs font-medium mb-1">
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>เพื่อนค้างคุณ (ค้างรับ)</span>
          </div>
          <div className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400">
            {formatCurrency(data.total_owed_to_me)}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40">
          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 text-xs font-medium mb-1">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>คุณค้างเพื่อน (ค้างจ่าย)</span>
          </div>
          <div className="text-lg sm:text-xl font-black text-amber-600 dark:text-amber-400">
            {formatCurrency(data.total_i_owe)}
          </div>
        </div>
      </div>

      {/* Longest Pending Debt Alert (if any) */}
      {data.longest_pending_debt ? (
        <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2.5 px-3 mb-3 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 border border-slate-100 dark:border-slate-700/60">
          <div className="flex items-center gap-2 truncate">
            <AlertCircle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
            <span className="truncate">
              ค้างนานสุด: <strong className="text-slate-800 dark:text-slate-100">{data.longest_pending_debt.friend_name}</strong> ฿{Number(data.longest_pending_debt.amount).toLocaleString()}
            </span>
          </div>
          <span className="text-[10px] text-slate-400 whitespace-nowrap">
            {data.longest_pending_debt.days_pending} วันแล้ว
          </span>
        </div>
      ) : (
        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-xl p-2.5 px-3 mb-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
          <span>ไม่มีรายการค้างชำระ ยอดเคลียร์ครบหมดแล้ว!</span>
        </div>
      )}

      {/* Context footer & quick link */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div>
          <span>{data.unsettled_bills_count} บิลที่ยังไม่เคลียร์</span>
        </div>

        <button
          onClick={onNavigateToDebts}
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-1 group py-1"
        >
          <span>ไปหน้าหารเงิน</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
};

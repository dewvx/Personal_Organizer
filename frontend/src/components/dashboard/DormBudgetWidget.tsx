import React, { useState, useEffect } from 'react';
import { Building2, AlertCircle, CheckCircle2, AlertTriangle, ArrowRight, Wallet, Sparkles } from 'lucide-react';
import { DormDailyBudget } from '../../types';
import { DormService } from '../../services/dormService';
import { formatCurrency } from '../../utils/formatters';

interface DormBudgetWidgetProps {
  onNavigateToDorm: () => void;
}

export const DormBudgetWidget: React.FC<DormBudgetWidgetProps> = ({ onNavigateToDorm }) => {
  const [data, setData] = useState<DormDailyBudget | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    DormService.getDailyBudget()
      .then((res) => {
        if (isMounted) setData(res);
      })
      .catch((err) => {
        console.error('Failed to load dorm daily budget', err);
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
        <div className="flex items-center justify-between mb-4">
          <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
          <div className="h-6 w-16 bg-slate-200 dark:bg-slate-800 rounded-full" />
        </div>
        <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded w-1/2 mb-3" />
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
      </div>
    );
  }

  if (!data) return null;

  const statusConfig = {
    safe: {
      badge: 'ใช้ได้สบาย',
      badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      icon: CheckCircle2,
    },
    warning: {
      badge: 'ใกล้หมดโควตา',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 border-amber-200 dark:border-amber-800',
      textClass: 'text-amber-600 dark:text-amber-400',
      icon: AlertTriangle,
    },
    exceeded: {
      badge: 'เกินงบวันนี้แล้ว',
      badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 border-rose-200 dark:border-rose-800',
      textClass: 'text-rose-600 dark:text-rose-400',
      icon: AlertCircle,
    },
  }[data.status];

  const StatusIcon = statusConfig.icon;

  return (
    <div className="bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 shadow-sm hover:shadow-md transition-all relative overflow-hidden">
      {/* Background Accent Pill */}
      <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-full blur-xl pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              โหมดหอพัก: งบรายวัน
            </span>
          </div>
        </div>

        <span
          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${statusConfig.badgeClass}`}
        >
          <StatusIcon className="w-3 h-3" />
          {statusConfig.badge}
        </span>
      </div>

      {/* Main KPI */}
      <div className="mb-3">
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          วันนี้ใช้ได้อีก
        </p>
        <div className="flex items-baseline gap-2 mt-0.5">
          <span className={`text-2xl sm:text-3xl font-black tracking-tight ${statusConfig.textClass}`}>
            {data.remaining_today < 0 ? '-' : ''}
            {formatCurrency(Math.abs(data.remaining_today))}
          </span>
          <span className="text-xs text-slate-400">
            / โควตา ฿{Math.round(data.daily_quota).toLocaleString()} วันนี้
          </span>
        </div>
      </div>

      {/* Progress bar of today's spending */}
      <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mb-3 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            data.status === 'exceeded'
              ? 'bg-rose-500'
              : data.status === 'warning'
              ? 'bg-amber-500'
              : 'bg-indigo-600'
          }`}
          style={{
            width: `${
              data.daily_quota > 0
                ? Math.min(100, Math.round((data.spent_today / data.daily_quota) * 100))
                : 100
            }%`,
          }}
        />
      </div>

      {/* Context footer & quick link */}
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex items-center gap-2">
          <span>เหลืออีก {data.remaining_days} วันในเดือนนี้</span>
          <span className="text-slate-300 dark:text-slate-700">•</span>
          <span>ใช้ไปแล้ว ฿{Number(data.spent_today).toLocaleString()}</span>
        </div>

        <button
          onClick={onNavigateToDorm}
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 flex items-center gap-1 group py-1"
        >
          <span>เข้าหน้าหอพัก</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </div>
  );
};

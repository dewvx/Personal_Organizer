import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Star,
  ListTodo,
  AlertTriangle,
  Coins,
  Plus,
  ArrowRight,
  PieChart,
  Award,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { DashboardService } from '../services/dashboardService';
import { EntryService } from '../services/entryService';
import { DashboardSummaryData, Entry, DashboardWidgetItem } from '../types';
import { formatCurrency } from '../utils/formatters';
import { renderCategoryIcon } from '../utils/categoryIcons';
import { useToast } from '../context/ToastContext';
import { StatCard } from '../components/dashboard/StatCard';
import { EntryCard } from '../components/entries/EntryCard';
import { Button } from '../components/common/Button';
import { EmptyState } from '../components/common/EmptyState';
import { StatCardSkeleton, EntryCardSkeleton } from '../components/common/SkeletonLoader';
import { HabitsWidget } from '../components/habits/HabitsWidget';
import { GoalsWidget } from '../components/goals/GoalsWidget';
import { NotesWidget } from '../components/notes/NotesWidget';
import { FinanceWidget } from '../components/finance/FinanceWidget';
import { RemindersWidget } from '../components/reminders/RemindersWidget';
import { DormBudgetWidget } from '../components/dashboard/DormBudgetWidget';
import { DormDebtsWidget } from '../components/dashboard/DormDebtsWidget';
import { MonthlyReviewModal } from '../components/dashboard/MonthlyReviewModal';
import { WeeklyReviewModal } from '../components/dashboard/WeeklyReviewModal';
import { DashboardLayoutModal } from '../components/dashboard/DashboardLayoutModal';

interface DashboardPageProps {
  onOpenNewEntry: () => void;
  onNavigateTab: (tab: string, categoryId?: number) => void;
  onEditEntry: (entry: Entry) => void;
  onDeleteEntry: (id: number) => void;
  onDuplicate?: (id: number) => void;
  onOpenShoppingMode?: (entry: Entry) => void;
  isDormMode?: boolean;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onOpenNewEntry,
  onNavigateTab,
  onEditEntry,
  onDeleteEntry,
  onDuplicate,
  onOpenShoppingMode,
  isDormMode,
}) => {
  const [data, setData] = useState<DashboardSummaryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isMonthlyReviewOpen, setIsMonthlyReviewOpen] = useState(false);
  const [isWeeklyReviewOpen, setIsWeeklyReviewOpen] = useState(false);
  const [isLayoutModalOpen, setIsLayoutModalOpen] = useState(false);
  const [layout, setLayout] = useState<DashboardWidgetItem[]>([
    { id: 'stats', label: 'สถิติภาพรวม (Summary Stats)', visible: true, order: 1 },
    { id: 'dorm_daily_budget', label: 'งบรายวันหอพัก (Dorm Daily Budget)', visible: true, order: 2 },
    { id: 'dorm_debts', label: 'หารเงิน & หนี้สินหอพัก (Dorm Debts)', visible: true, order: 3 },
    { id: 'reminders', label: 'การแจ้งเตือนสำคัญ (Smart Reminders)', visible: true, order: 4 },
    { id: 'habits', label: 'กิจวัตรประจำวัน (Daily Habits)', visible: true, order: 4 },
    { id: 'finance', label: 'สรุปการเงิน (Finance Summary)', visible: true, order: 5 },
    { id: 'notes', label: 'บันทึกด่วน & ไดอารี่ (Recent Notes)', visible: true, order: 6 },
    { id: 'goals', label: 'เป้าหมายชีวิต (Life Goals)', visible: true, order: 7 },
    { id: 'urgent_tasks', label: 'งานใกล้ถึงกำหนด (Upcoming Due)', visible: true, order: 8 },
    { id: 'budget', label: 'งบประมาณรายจ่าย (Expense Analytics)', visible: true, order: 9 },
    { id: 'recent_entries', label: 'รายการล่าสุด (Recent Lists)', visible: true, order: 10 },
  ]);
  const { showToast } = useToast();

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const [res, layoutRes] = await Promise.all([
        DashboardService.getSummary(),
        DashboardService.getLayout().catch(() => null),
      ]);
      setData(res);
      if (layoutRes && Array.isArray(layoutRes) && layoutRes.length > 0) {
        setLayout(layoutRes);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.message || err.message || 'ไม่สามารถโหลดข้อมูลภาพรวมได้');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'weekly-review' || params.get('action') === 'weekly-review') {
      setIsWeeklyReviewOpen(true);
    }
  }, []);

  const handleToggleStatus = async (id: number, currentStatus: Entry['status']) => {
    const nextStatus = currentStatus === 'completed' ? 'pending' : 'completed';
    try {
      await EntryService.toggleStatus(id, nextStatus);
      showToast(nextStatus === 'completed' ? 'ทำเครื่องหมายว่าเสร็จแล้ว' : 'เปลี่ยนสถานะเป็นรอดำเนินการ');
      loadDashboard();
    } catch (err) {
      showToast('ไม่สามารถอัปเดตสถานะได้', 'error');
    }
  };

  const handleToggleFavorite = async (id: number, currentFavorite: boolean) => {
    try {
      await EntryService.toggleFavorite(id, !currentFavorite);
      showToast(!currentFavorite ? 'ปักหมุดรายการโปรดแล้ว' : 'ยกเลิกรายการโปรดแล้ว');
      loadDashboard();
    } catch (err) {
      showToast('ไม่สามารถอัปเดตสถานะโปรดได้', 'error');
    }
  };

  const handleToggleArchive = async (id: number, currentArchived: boolean) => {
    try {
      await EntryService.toggleArchive(id, !currentArchived);
      showToast(!currentArchived ? 'เก็บเข้าคลังเรียบร้อย' : 'นำออกจากคลังเรียบร้อย');
      loadDashboard();
    } catch (err) {
      showToast('ไม่สามารถจัดการคลังได้', 'error');
    }
  };

  const handleToggleSubItem = async (itemId: number, currentCompleted: boolean) => {
    try {
      await EntryService.toggleSubItem(itemId, currentCompleted);
      loadDashboard();
    } catch (err) {
      showToast('ไม่สามารถอัปเดตรายการย่อยได้', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
        <div className="space-y-3">
          <EntryCardSkeleton />
          <EntryCardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-center my-6">
        <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>
        <p className="text-xs text-rose-500 dark:text-rose-400 mt-1">โปรดตรวจสอบการเชื่อมต่อ PostgreSQL ใน backend/.env</p>
        <Button onClick={loadDashboard} size="sm" variant="secondary" className="mt-4">
          ลองใหม่อีกครั้ง
        </Button>
      </div>
    );
  }

  const summary = data?.summary;
  const overdueItems = data?.overdue || [];
  const upcomingItems = data?.upcomingDue || [];
  const recentItems = data?.recentEntries || [];
  const expenseByCategory = data?.expenseByCategory || [];
  const totalExpense = summary?.total_expense_amount || 0;

  const renderWidget = (id: string) => {
    switch (id) {
      case 'stats':
        return (
          <div key="stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              title="รายการทั้งหมด"
              value={summary?.total_entries || 0}
              subtitle="ในทุกหมวดหมู่"
              icon={ListTodo}
              colorClass="text-indigo-600 dark:text-indigo-400"
              bgClass="bg-indigo-50 dark:bg-indigo-950/50"
              onClick={() => onNavigateTab('all')}
            />
            <StatCard
              title="รอดำเนินการ"
              value={summary?.pending_entries || 0}
              subtitle="ยังไม่เสร็จสิ้น"
              icon={Clock}
              colorClass="text-amber-600 dark:text-amber-400"
              bgClass="bg-amber-50 dark:bg-amber-950/50"
              onClick={() => onNavigateTab('all')}
            />
            <StatCard
              title="เสร็จสิ้นแล้ว"
              value={summary?.completed_entries || 0}
              subtitle="เป้าหมายที่สำเร็จ"
              icon={CheckCircle2}
              colorClass="text-emerald-600 dark:text-emerald-400"
              bgClass="bg-emerald-50 dark:bg-emerald-950/50"
              onClick={() => onNavigateTab('all')}
            />
            <StatCard
              title="รายการโปรด"
              value={summary?.favorite_entries || 0}
              subtitle="ปักหมุดสำคัญ"
              icon={Star}
              colorClass="text-rose-600 dark:text-rose-400"
              bgClass="bg-rose-50 dark:bg-rose-950/50"
              onClick={() => onNavigateTab('favorites')}
            />
          </div>
        );
      case 'dorm_daily_budget':
        if (!isDormMode) return null;
        return (
          <DormBudgetWidget
            key="dorm_daily_budget"
            onNavigateToDorm={() => onNavigateTab('dorm')}
          />
        );
      case 'dorm_debts':
        if (!isDormMode) return null;
        return (
          <DormDebtsWidget
            key="dorm_debts"
            onNavigateToDebts={() => onNavigateTab('dorm')}
          />
        );
      case 'habits':
        return <HabitsWidget key="habits" />;
      case 'goals':
        return <GoalsWidget key="goals" onNavigateToGoals={() => onNavigateTab('goals')} />;
      case 'notes':
        return <NotesWidget key="notes" onNavigateNotes={() => onNavigateTab('notes')} />;
      case 'finance':
        return <FinanceWidget key="finance" onNavigateFinance={() => onNavigateTab('finance')} />;
      case 'reminders':
        return <RemindersWidget key="reminders" onNavigateReminders={() => onNavigateTab('reminders')} />;
      case 'budget':
        if (totalExpense <= 0) return null;
        return (
          <div key="budget" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    สรุปรายจ่ายและงบประมาณ (Expense Analytics)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ยอดรวมทั้งหมด {formatCurrency(totalExpense)} จาก {expenseByCategory.reduce((a, b) => a + b.entry_count, 0)} รายการ
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400 px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/50">
                <PieChart className="w-4 h-4" />
                <span>{formatCurrency(totalExpense)}</span>
              </div>
            </div>

            <div className="space-y-3">
              {expenseByCategory.map((cat, idx) => {
                const percentage = totalExpense > 0 ? Math.round((cat.total_amount / totalExpense) * 100) : 0;
                return (
                  <div key={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: cat.category_color }}
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          {renderCategoryIcon(cat.category_icon, 'w-3.5 h-3.5 text-slate-400')}
                          <span>{cat.category_name}</span>
                        </span>
                        <span className="text-slate-400 text-[11px]">({cat.entry_count} รายการ)</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {formatCurrency(cat.total_amount)}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-400 w-9 text-right">
                          {percentage}%
                        </span>
                      </div>
                    </div>

                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${percentage}%`,
                          backgroundColor: cat.category_color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      case 'urgent_tasks':
        if (upcomingItems.length === 0) return null;
        return (
          <div key="urgent_tasks" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>ใกล้ถึงกำหนด (7 วันข้างหน้า)</span>
              </h3>
              <span className="text-xs text-slate-400 font-medium">{upcomingItems.length} รายการ</span>
            </div>
            <div className="space-y-2.5">
              {upcomingItems.map((entry) => (
                <EntryCard
                  key={entry.id}
                  entry={entry}
                  onToggleStatus={handleToggleStatus}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleArchive={handleToggleArchive}
                  onEdit={onEditEntry}
                  onDelete={onDeleteEntry}
                  onToggleSubItem={handleToggleSubItem}
                  onDuplicate={onDuplicate}
                  onOpenShoppingMode={onOpenShoppingMode}
                />
              ))}
            </div>
          </div>
        );
      case 'recent_entries':
        return (
          <div key="recent_entries" className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <ListTodo className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>รายการล่าสุด (Recent Entries)</span>
              </h3>
              <button
                onClick={() => onNavigateTab('all')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 flex items-center gap-1"
              >
                <span>ดูทั้งหมด</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentItems.length === 0 ? (
              <EmptyState
                title="ยังไม่มีรายการใด ๆ"
                description="กดปุ่ม 'สร้างรายการใหม่' เพื่อเริ่มต้นจดบันทึก To-do, สินค้า, หรือค่าใช้จ่าย"
                actionLabel="สร้างรายการแรก"
                onAction={onOpenNewEntry}
              />
            ) : (
              <div className="space-y-2.5">
                {recentItems.map((entry) => (
                  <EntryCard
                    key={entry.id}
                    entry={entry}
                    onToggleStatus={handleToggleStatus}
                    onToggleFavorite={handleToggleFavorite}
                    onToggleArchive={handleToggleArchive}
                    onEdit={onEditEntry}
                    onDelete={onDeleteEntry}
                    onToggleSubItem={handleToggleSubItem}
                    onDuplicate={onDuplicate}
                    onOpenShoppingMode={onOpenShoppingMode}
                  />
                ))}
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-150">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-indigo-950 via-indigo-900 to-slate-900 dark:from-slate-900 dark:via-indigo-950 dark:to-slate-900 rounded-3xl p-5 sm:p-6 text-white shadow-md border border-indigo-900/50">
        <div>
          <span className="inline-block text-[11px] font-semibold tracking-wider uppercase text-indigo-300 bg-white/10 px-2.5 py-0.5 rounded-full mb-1.5">
            ภาพรวมส่วนตัว (Dashboard)
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">ยินดีต้อนรับสู่ Personal Organizer</h2>
          <p className="text-xs sm:text-sm text-indigo-200 mt-1">
            คุณมี {summary?.pending_entries || 0} รายการที่กำลังรอดำเนินการในขณะนี้
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            onClick={() => setIsLayoutModalOpen(true)}
            size="md"
            className="bg-white/10 hover:bg-white/20 active:bg-white/25 text-white font-semibold text-xs sm:text-sm border border-white/20 backdrop-blur-sm"
            leftIcon={<SlidersHorizontal className="w-4 h-4 text-indigo-200" />}
          >
            จัดแต่ง Dashboard
          </Button>

          <Button
            onClick={() => setIsWeeklyReviewOpen(true)}
            size="md"
            className="bg-white/10 hover:bg-white/20 active:bg-white/25 text-white font-semibold text-xs sm:text-sm border border-white/20 backdrop-blur-sm"
            leftIcon={<Sparkles className="w-4 h-4 text-emerald-300" />}
          >
            ทบทวนสัปดาห์นี้
          </Button>

          <Button
            onClick={() => setIsMonthlyReviewOpen(true)}
            size="md"
            className="bg-white/10 hover:bg-white/20 active:bg-white/25 text-white font-semibold text-xs sm:text-sm border border-white/20 backdrop-blur-sm"
            leftIcon={<Award className="w-4 h-4 text-amber-300" />}
          >
            สรุปประจำเดือน
          </Button>

          <Button
            onClick={onOpenNewEntry}
            size="md"
            className="bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold text-xs sm:text-sm shadow-md shadow-indigo-950/40 border border-indigo-400/30"
            leftIcon={<Plus className="w-4 h-4 stroke-[2.5]" />}
          >
            สร้างรายการใหม่
          </Button>
        </div>
      </div>

      {/* Overdue Alert Banner (If Any) */}
      {overdueItems.length > 0 && (
        <div className="flex items-center justify-between p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 animate-in slide-in-from-top-2 duration-150">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/80 flex items-center justify-center text-rose-600 dark:text-rose-300 flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-bold">มี {overdueItems.length} รายการที่เลยวันกำหนดส่งแล้ว!</p>
              <p className="text-[11px] sm:text-xs text-rose-600 dark:text-rose-400 mt-0.5">กรุณาตรวจสอบและดำเนินการให้เสร็จสิ้น</p>
            </div>
          </div>
          <button
            onClick={() => onNavigateTab('all')}
            className="text-xs font-semibold text-rose-700 dark:text-rose-300 hover:text-rose-900 dark:hover:text-rose-100 flex items-center gap-1"
          >
            <span>ดูทั้งหมด</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODULAR WIDGETS DISPLAY (FEAT-E1)                              */}
      {/* ============================================================== */}
      {layout
        .filter((w) => w.visible)
        .sort((a, b) => a.order - b.order)
        .map((w) => renderWidget(w.id))}

      {/* Dashboard Layout Customization Modal (FEAT-E1) */}
      <DashboardLayoutModal
        isOpen={isLayoutModalOpen}
        onClose={() => setIsLayoutModalOpen(false)}
        currentLayout={layout}
        onLayoutUpdated={(newLayout) => setLayout(newLayout)}
      />

      {/* Monthly Review & PDF Report Modal (FEAT-C2) */}
      <MonthlyReviewModal
        isOpen={isMonthlyReviewOpen}
        onClose={() => setIsMonthlyReviewOpen(false)}
      />

      {/* Weekly Review & Pending Tasks Manager (Phase 3) */}
      <WeeklyReviewModal
        isOpen={isWeeklyReviewOpen}
        onClose={() => setIsWeeklyReviewOpen(false)}
        onTasksUpdated={loadDashboard}
      />
    </div>
  );
};

import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Coins,
  TrendingDown,
  TrendingUp,
  Flame,
  Calendar,
  Archive,
  ArrowRight,
  CheckSquare,
  Square,
  Sparkles,
  Receipt,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { WeeklyReviewReportData, Entry } from '../../types';
import { DashboardService } from '../../services/dashboardService';
import { EntryService } from '../../services/entryService';
import { formatCurrency } from '../../utils/formatters';
import { renderCategoryIcon } from '../../utils/categoryIcons';
import { Button } from '../common/Button';
import { useToast } from '../../context/ToastContext';

interface WeeklyReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTasksUpdated?: () => void;
}

export const WeeklyReviewModal: React.FC<WeeklyReviewModalProps> = ({
  isOpen,
  onClose,
  onTasksUpdated,
}) => {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [report, setReport] = useState<WeeklyReviewReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [isActing, setIsActing] = useState<boolean>(false);
  const { showToast } = useToast();

  const formatDateParam = (d: Date): string => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const fetchReport = useCallback(async (dateObj: Date) => {
    try {
      setLoading(true);
      const dateStr = formatDateParam(dateObj);
      const data = await DashboardService.getWeeklyReview(dateStr);
      setReport(data);
      setSelectedTaskIds([]); // Reset selection when date changes
    } catch (err) {
      console.error('Failed to load weekly review', err);
      showToast('ไม่สามารถโหลดข้อมูลสรุปสัปดาห์ได้', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOpen) {
      fetchReport(currentDate);
    }
  }, [isOpen, currentDate, fetchReport]);

  if (!isOpen) return null;

  const handlePrevWeek = () => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() - 7);
      return d;
    });
  };

  const handleNextWeek = () => {
    setCurrentDate((prev) => {
      const d = new Date(prev);
      d.setDate(d.getDate() + 7);
      return d;
    });
  };

  const handleSelectAll = () => {
    if (!report) return;
    if (selectedTaskIds.length === report.tasks.pendingTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(report.tasks.pendingTasks.map((t) => t.id));
    }
  };

  const handleToggleTask = (id: number) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkAction = async (
    action: 'reschedule_next_week' | 'reschedule_tomorrow' | 'mark_completed' | 'archive'
  ) => {
    if (selectedTaskIds.length === 0 || isActing) return;

    try {
      setIsActing(true);
      const res = await EntryService.bulkAction({
        entry_ids: selectedTaskIds,
        action,
      });

      const actionLabels = {
        reschedule_next_week: 'เลื่อนไปสัปดาห์หน้าเรียบร้อยแล้ว',
        reschedule_tomorrow: 'เลื่อนเป็นวันพรุ่งนี้เรียบร้อยแล้ว',
        mark_completed: 'ทำเครื่องหมายว่าเสร็จแล้ว',
        archive: 'เก็บเข้าคลัง (Archive) เรียบร้อยแล้ว',
      };

      showToast(`ดำเนินการสำเร็จ ${res.count} รายการ: ${actionLabels[action]}`, 'success');
      setSelectedTaskIds([]);

      // Reload report and notify dashboard
      await fetchReport(currentDate);
      if (onTasksUpdated) {
        onTasksUpdated();
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || err.message || 'เกิดข้อผิดพลาดในการดำเนินการกลุ่ม', 'error');
    } finally {
      setIsActing(false);
    }
  };

  const formatPeriodDisplay = (startStr: string, endStr: string) => {
    const parse = (s: string) => {
      const [y, m, d] = s.split('-');
      return `${parseInt(d, 10)}/${parseInt(m, 10)}`;
    };
    return `${parse(startStr)} - ${parse(endStr)} (${startStr.split('-')[0]})`;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto animate-in fade-in duration-150">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="flex min-h-full items-center justify-center p-2 sm:p-4 text-center">
        <div className="relative transform overflow-hidden rounded-3xl bg-white dark:bg-slate-900 p-4 sm:p-6 text-left shadow-2xl transition-all w-full max-w-3xl border border-slate-200/80 dark:border-slate-800 max-h-[92vh] flex flex-col">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    ทบทวนประจำสัปดาห์ (Weekly Review)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {report
                      ? `สัปดาห์: ${formatPeriodDisplay(report.period.startDate, report.period.endDate)}`
                      : 'กำลังโหลดข้อมูล...'}
                  </p>
                </div>
              </div>
            </div>

            {/* Navigation & Close */}
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1">
                <button
                  onClick={handlePrevWeek}
                  className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  title="สัปดาห์ก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-w-[110px] text-center">
                  {report
                    ? `${report.period.startDate.slice(5)} ~ ${report.period.endDate.slice(5)}`
                    : 'สัปดาห์นี้'}
                </span>
                <button
                  onClick={handleNextWeek}
                  className="p-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  title="สัปดาห์ถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto py-4 space-y-6">
            {loading ? (
              <div className="space-y-4 py-8">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
                <div className="h-44 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
              </div>
            ) : !report ? (
              <div className="py-12 text-center text-sm text-slate-400">
                ไม่สามารถโหลดข้อมูลรายงานประจำสัปดาห์ได้
              </div>
            ) : (
              <>
                {/* 1. KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {/* Tasks Completion */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      ภารกิจสำเร็จ
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100">
                      {report.tasks.completedCount}
                      <span className="text-xs font-normal text-slate-400 ml-1">
                        / {report.tasks.total}
                      </span>
                    </div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                      {report.tasks.completionRate}% สำเร็จ
                    </div>
                  </div>

                  {/* Pending Tasks */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      งานค้าง/รอจัดการ
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100">
                      {report.tasks.pendingCount}
                      <span className="text-xs font-normal text-slate-400 ml-1">รายการ</span>
                    </div>
                    <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
                      {report.tasks.pendingCount === 0 ? 'เคลียร์หมดแล้ว 🎉' : 'เลือกจัดการด้านล่าง'}
                    </div>
                  </div>

                  {/* Financials (Expense vs Prev Week) */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">
                      <Coins className="w-3.5 h-3.5 text-indigo-500" />
                      รายจ่ายสัปดาห์นี้
                    </div>
                    <div className="text-lg sm:text-xl font-black text-slate-800 dark:text-slate-100 truncate">
                      {formatCurrency(report.financials.currentExpense)}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] mt-1 font-semibold">
                      {report.financials.expenseDiffPercent !== null && (
                        report.financials.expenseDiff >= 0 ? (
                          <span className="text-rose-500 inline-flex items-center gap-0.5">
                            <TrendingUp className="w-3 h-3" />+{report.financials.expenseDiffPercent}%
                          </span>
                        ) : (
                          <span className="text-emerald-500 inline-flex items-center gap-0.5">
                            <TrendingDown className="w-3 h-3" />{report.financials.expenseDiffPercent}%
                          </span>
                        )
                      )}
                      <span className="text-slate-400 font-normal text-[10px]">เทียบสัปดาห์ก่อน</span>
                    </div>
                  </div>

                  {/* Habits Consistency */}
                  <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium mb-1">
                      <Flame className="w-3.5 h-3.5 text-rose-500" />
                      กิจวัตร (Habits)
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-slate-800 dark:text-slate-100">
                      {report.habits.overallRate}%
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
                      {report.habits.list.length} กิจวัตรติดตาม
                    </div>
                  </div>
                </div>

                {/* 2. Pending Tasks & Thumb-friendly Bulk Actions */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-500" />
                        งานค้างและงานที่ต้องจัดสรร ({report.tasks.pendingTasks.length})
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        เลือกรายการที่ต้องการแล้วกดจัดสรรได้ทีละกลุ่มในคลิกเดียว
                      </p>
                    </div>

                    {report.tasks.pendingTasks.length > 0 && (
                      <button
                        onClick={handleSelectAll}
                        className="self-start sm:self-auto text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 py-1 px-2 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                      >
                        {selectedTaskIds.length === report.tasks.pendingTasks.length ? (
                          <>
                            <CheckSquare className="w-3.5 h-3.5" /> ยกเลิกการเลือกทั้งหมด
                          </>
                        ) : (
                          <>
                            <Square className="w-3.5 h-3.5" /> เลือกทั้งหมด ({report.tasks.pendingTasks.length})
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {report.tasks.pendingTasks.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                      🎉 ยอดเยี่ยมมาก! ไม่มีงานค้างในสัปดาห์นี้
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {report.tasks.pendingTasks.map((task) => {
                        const isSelected = selectedTaskIds.includes(task.id);
                        return (
                          <div
                            key={task.id}
                            onClick={() => handleToggleTask(task.id)}
                            className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                                : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // handled by parent onClick
                              className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300 dark:border-slate-600"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {task.title}
                                </span>
                                {task.priority === 'urgent' && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 font-bold">
                                    ด่วนมาก
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                {task.category_name && (
                                  <span>{task.category_name}</span>
                                )}
                                {task.due_date && (
                                  <span>กำหนด: {task.due_date}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Bulk Action Buttons (Thumb-friendly on Mobile) */}
                  {selectedTaskIds.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 w-full sm:w-auto">
                        เลือกแล้ว {selectedTaskIds.length} รายการ:
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isActing}
                        onClick={() => handleBulkAction('reschedule_next_week')}
                        className="flex-1 sm:flex-initial text-xs"
                      >
                        <Calendar className="w-3.5 h-3.5 mr-1 text-indigo-500" />
                        เลื่อนไปสัปดาห์หน้า
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isActing}
                        onClick={() => handleBulkAction('reschedule_tomorrow')}
                        className="flex-1 sm:flex-initial text-xs"
                      >
                        <Clock className="w-3.5 h-3.5 mr-1 text-sky-500" />
                        เลื่อนเป็นพรุ่งนี้
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isActing}
                        onClick={() => handleBulkAction('mark_completed')}
                        className="flex-1 sm:flex-initial text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                        ทำเสร็จแล้ว
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isActing}
                        onClick={() => handleBulkAction('archive')}
                        className="flex-1 sm:flex-initial text-xs text-slate-600 dark:text-slate-300"
                      >
                        <Archive className="w-3.5 h-3.5 mr-1 text-slate-500" />
                        เข้าคลัง
                      </Button>
                    </div>
                  )}
                </div>

                {/* 3. Habits Progress */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 space-y-3">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-rose-500" />
                    ความสม่ำเสมอของกิจวัตร (Habits Matrix)
                  </h4>
                  {report.habits.list.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">ยังไม่มีกิจวัตรที่ตั้งไว้</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {report.habits.list.map((habit) => (
                        <div
                          key={habit.id}
                          className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: habit.color || '#6366F1' }}
                            />
                            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {habit.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {habit.completed_days}/{habit.target_days} วัน
                            </span>
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-lg ${
                                habit.completion_rate >= 80
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                                  : habit.completion_rate >= 50
                                  ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                                  : 'bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {habit.completion_rate}%
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 4. Weekly Wins (Accomplishments) */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 space-y-3">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ภารกิจที่ทำสำเร็จในสัปดาห์นี้ ({report.tasks.completedTasks.length})
                  </h4>
                  {report.tasks.completedTasks.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">ยังไม่มีรายการที่เสร็จในสัปดาห์นี้</div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {report.tasks.completedTasks.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-emerald-50/40 dark:bg-emerald-950/20 text-xs text-slate-700 dark:text-slate-300"
                        >
                          <div className="flex items-center gap-2 truncate">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                            <span className="truncate line-through opacity-80">{t.title}</span>
                          </div>
                          {t.category_name && (
                            <span className="text-[10px] text-slate-400 ml-2 flex-shrink-0">
                              {t.category_name}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 5. Upcoming Bills (If available) */}
                {report.upcomingBills && report.upcomingBills.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 space-y-3">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-indigo-500" />
                      บิลที่ใกล้ถึงกำหนดชำระเร็วๆ นี้ ({report.upcomingBills.length})
                    </h4>
                    <div className="space-y-2">
                      {report.upcomingBills.map((bill: any) => (
                        <div
                          key={bill.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {bill.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              ครบกำหนด: {bill.next_due_date}
                            </div>
                          </div>
                          <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                            {formatCurrency(bill.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

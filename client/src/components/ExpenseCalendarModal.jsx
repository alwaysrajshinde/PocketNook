import React, { useState, useEffect } from 'react';
import { X, Calendar, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { buildMonthCalendarData } from '../services/habitAnalyticsService';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ExpenseCalendarModal({
  isOpen,
  onClose,
  initialMonth,
  transactions = [],
  formatCurrency = (v) => `₹${Math.round(v)}`,
  onSelectDate
}) {
  const [monthStr, setMonthStr] = useState(initialMonth || new Date().toISOString().slice(0, 7));

  useEffect(() => {
    if (isOpen && initialMonth) setMonthStr(initialMonth);
  }, [isOpen, initialMonth]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const cal = buildMonthCalendarData(transactions, monthStr);

  const shiftMonth = (delta) => {
    const [yr, mo] = monthStr.split('-').map((v) => parseInt(v, 10));
    const d = new Date(yr, mo - 1 + delta, 1);
    setMonthStr(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const monthLabel = new Date(`${monthStr}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      data-testid="expense-calendar-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 z-10 space-y-4 border border-white/40 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
              <Calendar size={16} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Expense Activity Calendar</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {cal.loggedDaysCount} logged · {cal.reviewedDaysCount} reviewed
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close activity calendar"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Month Switcher */}
        <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-white/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10">
          <button type="button" onClick={() => shiftMonth(-1)} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs font-extrabold text-slate-900 dark:text-white">{monthLabel}</span>
          <button type="button" onClick={() => shiftMonth(1)} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">
            <ChevronRight size={16} />
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 space-y-2">
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="text-[10px] font-bold text-slate-400 py-1">{wd}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: cal.firstWeekday }).map((_, i) => (
              <div key={`pad-${i}`} className="h-11" />
            ))}
            {cal.days.map((day) => {
              const isLogged = day.status === 'logged';
              const isReviewed = day.status === 'reviewed';
              const isFuture = day.status === 'future';

              return (
                <button
                  key={day.dateStr}
                  type="button"
                  disabled={isFuture}
                  onClick={() => {
                    onClose();
                    if (onSelectDate) onSelectDate(day.dateStr);
                  }}
                  className={`h-12 rounded-xl flex flex-col items-center justify-center text-xs font-bold transition-all border ${
                    isFuture
                      ? 'opacity-35 border-transparent text-slate-400 cursor-default'
                      : isLogged
                      ? 'bg-[#1D72B8]/10 border-[#1D72B8]/30 text-[#1D72B8] dark:text-[#93C5FD] cursor-pointer hover:bg-[#1D72B8]/20'
                      : isReviewed
                      ? 'bg-emerald-50 dark:bg-emerald-900/25 border-emerald-200 dark:border-emerald-700/40 text-emerald-700 dark:text-emerald-300 cursor-pointer'
                      : 'bg-slate-50/70 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/10 text-slate-700 dark:text-slate-300 cursor-pointer hover:border-[#1D72B8]/40'
                  }`}
                >
                  <span>{day.dayNum}</span>
                  {isLogged && (
                    <span className="text-[9.5px] font-extrabold leading-none tabular-nums truncate max-w-[92%] mt-0.5">
                      {formatCurrency(day.totalSpent)}
                    </span>
                  )}
                  {isReviewed && <CheckCircle2 size={9} className="mt-0.5" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center justify-center gap-4 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#1D72B8]" /> Logged
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Reviewed
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full border border-slate-400" /> Unlogged
          </span>
        </div>
      </div>
    </div>
  );
}

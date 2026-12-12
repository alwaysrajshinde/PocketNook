import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { buildMonthCalendarData } from '../services/habitAnalyticsService';
import { getLocalDateStr } from '../utils/localDate';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatTileAmount(val) {
  const n = Math.round(Number(val) || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (n >= 10000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${n.toLocaleString('en-IN')}`;
}

export default function ExpenseCalendarModal({
  isOpen,
  onClose,
  initialMonth,
  transactions = [],
  formatCurrency = (v) => `₹${Math.round(v)}`,
  onSelectDate
}) {
  const todayIso = getLocalDateStr();
  const [monthStr, setMonthStr] = useState(initialMonth || todayIso.slice(0, 7));

  useEffect(() => {
    if (isOpen && initialMonth) {
      setMonthStr(initialMonth);
    }
  }, [isOpen, initialMonth]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const cal = useMemo(() => buildMonthCalendarData(transactions, monthStr), [transactions, monthStr]);

  if (!isOpen) return null;

  const monthTotal = cal.days.reduce((sum, d) => sum + (d.totalSpent || 0), 0);
  const maxDaySpend = cal.days.reduce((m, d) => Math.max(m, d.totalSpent || 0), 0);
  const dailyAvg = cal.loggedDaysCount > 0 ? monthTotal / cal.loggedDaysCount : 0;

  const shiftMonth = (delta) => {
    const [yr, mo] = monthStr.split('-').map((v) => parseInt(v, 10));
    const d = new Date(yr, mo - 1 + delta, 1);
    setMonthStr(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const monthLabel = new Date(`${monthStr}-01T00:00:00`).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric'
  });

  const isCurrentMonth = monthStr === todayIso.slice(0, 7);

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="expense-calendar-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative z-10 w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Drag Handle + Header */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Activity Calendar</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {formatCurrency(monthTotal)} spent · {cal.loggedDaysCount} days · Avg {formatCurrency(dailyAvg)}/d
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close activity calendar"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 pb-safe space-y-3.5">
          {/* Month Switcher */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold text-[#0B1220] dark:text-white">{monthLabel}</span>
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => setMonthStr(todayIso.slice(0, 7))}
                  className="px-2 py-0.5 rounded-full bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#60A5FA] text-[10.5px] font-bold cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* Tile Calendar Grid */}
          <div className="p-3 rounded-2xl bg-slate-50/90 dark:bg-[#0F172A] border border-slate-200/80 dark:border-white/10 space-y-2">
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="text-[10.5px] font-bold text-slate-400 py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {Array.from({ length: cal.firstWeekday }).map((_, i) => (
                <div key={`pad-${i}`} className="h-12" />
              ))}
              {cal.days.map((day) => {
                const isLogged = day.status === 'logged';
                const isReviewed = day.status === 'reviewed';
                const isFuture = day.status === 'future';
                const isToday = day.dateStr === todayIso;
                const isHigh = isLogged && maxDaySpend > 0 && day.totalSpent / maxDaySpend >= 0.7;

                return (
                  <button
                    key={day.dateStr}
                    type="button"
                    disabled={isFuture}
                    onClick={() => {
                      onClose();
                      if (onSelectDate) onSelectDate(day.dateStr);
                    }}
                    className={`h-12 rounded-xl flex flex-col items-center justify-center transition-all border ${
                      isFuture
                        ? 'opacity-30 border-transparent text-slate-400 cursor-default'
                        : isLogged
                        ? isHigh
                          ? 'bg-[#1D72B8]/18 dark:bg-[#1D72B8]/25 border-[#1D72B8]/55 text-[#0B1220] dark:text-white cursor-pointer hover:border-[#1D72B8]'
                          : 'bg-[#1D72B8]/8 dark:bg-[#1D72B8]/14 border-[#1D72B8]/35 text-[#1D72B8] dark:text-[#93C5FD] cursor-pointer hover:border-[#1D72B8]'
                        : isReviewed
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 cursor-pointer'
                        : `bg-white/70 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 cursor-pointer hover:border-[#1D72B8]/50 ${
                            isToday ? 'ring-1 ring-[#1D72B8]' : ''
                          }`
                    }`}
                  >
                    <span className={`text-xs font-extrabold leading-none tabular-nums ${
                      isLogged ? 'text-[#0B1220] dark:text-white' : ''
                    }`}>
                      {day.dayNum}
                    </span>
                    {isLogged && (
                      <span className="text-[8.5px] sm:text-[9.5px] font-bold leading-none tracking-tight tabular-nums mt-1 truncate max-w-[96%] text-[#1D72B8] dark:text-[#7DD3FC]">
                        {formatTileAmount(day.totalSpent)}
                      </span>
                    )}
                    {isReviewed && <CheckCircle2 size={10} className="mt-1" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-center gap-4 text-[10.5px] font-medium text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#1D72B8]" /> Spent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Reviewed ₹0
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full border border-slate-400" /> Unlogged
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

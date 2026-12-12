import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Check, Plus, Flame, ReceiptText } from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import {
  getDayCheckinSummary,
  getReviewedDates,
  markDayReviewed,
  unmarkDayReviewed,
  REVIEWED_DATES_EVENT
} from '../services/habitAnalyticsService';

function toLocalISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shiftISODate(iso, deltaDays) {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return toLocalISODate(new Date(y, m - 1, d + deltaDays));
}

function formatShortTab(iso, todayIso) {
  if (iso === todayIso) return 'Today';
  if (iso === shiftISODate(todayIso, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short'
  });
}

export default function DailyCheckinModal({
  isOpen,
  onClose,
  dateStr,
  transactions = [],
  formatCurrency = (v) => `₹${Math.round(v)}`,
  onAddExpenseForDate
}) {
  const todayIso = toLocalISODate(new Date());
  const [selectedDate, setSelectedDate] = useState(dateStr || todayIso);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setSelectedDate(dateStr || toLocalISODate(new Date()));
    }
  }, [isOpen, dateStr]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    const onSync = () => setTick((t) => t + 1);
    window.addEventListener(REVIEWED_DATES_EVENT, onSync);
    return () => window.removeEventListener(REVIEWED_DATES_EVENT, onSync);
  }, []);

  const reviewedMap = useMemo(() => getReviewedDates(), [tick, isOpen]);

  // Last 5 days for quick, roomy 1-tap switching
  const recentDays = useMemo(() => {
    return Array.from({ length: 5 }, (_, idx) => {
      const iso = shiftISODate(todayIso, -idx);
      return {
        iso,
        label: formatShortTab(iso, todayIso),
        isReviewed: Boolean(reviewedMap[iso])
      };
    });
  }, [todayIso, reviewedMap]);

  const reviewStreak = useMemo(() => {
    let streak = 0;
    let cursor = reviewedMap[todayIso] ? todayIso : shiftISODate(todayIso, -1);
    while (reviewedMap[cursor]) {
      streak += 1;
      cursor = shiftISODate(cursor, -1);
    }
    return streak;
  }, [todayIso, reviewedMap]);

  if (!isOpen) return null;

  const summary = getDayCheckinSummary(transactions, selectedDate);

  const handleToggleReviewed = () => {
    if (summary.isReviewed) {
      unmarkDayReviewed(selectedDate);
    } else {
      markDayReviewed(selectedDate, { zeroSpendConfirmed: summary.expenseCount === 0 });
    }
    setTick((t) => t + 1);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="daily-checkin-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative z-10 w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Drag Handle + Sheet Header */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Daily Check-in</h3>
              {reviewStreak > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                  <Flame size={11} />
                  <span>{reviewStreak}d</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close daily check-in"
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Quick Day Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-3">
            {recentDays.map((d) => {
              const isSelected = d.iso === selectedDate;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDate(d.iso)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#0B1220] dark:bg-white text-white dark:text-[#0B1220]'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{d.label}</span>
                  {d.isReviewed && (
                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-emerald-400' : 'bg-emerald-500'}`} />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Clean Summary Row */}
          <div className="p-4 rounded-2xl bg-[#F4F7FB] dark:bg-[#162033] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatShortTab(selectedDate, todayIso)} · {summary.expenseCount}{' '}
                {summary.expenseCount === 1 ? 'expense' : 'expenses'}
              </div>
              <div className="text-2xl font-extrabold text-[#0B1220] dark:text-white tabular-nums mt-0.5">
                {formatCurrency(summary.totalSpent)}
              </div>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                summary.isReviewed
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300'
              }`}
            >
              {summary.isReviewed ? 'Reviewed ✓' : 'Not reviewed'}
            </span>
          </div>

          {/* Entries */}
          {summary.transactions.length === 0 ? (
            <div className="py-6 text-center space-y-1.5">
              <ReceiptText size={24} className="mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-[#0B1220] dark:text-white">No expenses logged</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add a missed expense or confirm ₹0 spend for this day.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {summary.transactions.map((tx) => (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#1D72B8]/10 flex items-center justify-center shrink-0">
                      <CategoryIcon name={tx.category} color="#1D72B8" size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0B1220] dark:text-white truncate">
                        {tx.description || tx.category}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {tx.category} · {tx.payment_mode || 'UPI'}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[#0B1220] dark:text-white tabular-nums shrink-0">
                    {formatCurrency(Math.abs(parseFloat(tx.amount) || 0))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Bottom Actions */}
        <div className="px-5 py-3.5 pb-safe border-t border-slate-100 dark:border-white/10 flex items-center gap-2.5 bg-white dark:bg-[#0F172A]">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onAddExpenseForDate) onAddExpenseForDate(selectedDate);
            }}
            className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-[#0B1220] dark:text-white flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            <span>Add Expense</span>
          </button>
          <button
            type="button"
            data-testid="daily-checkin-mark-reviewed-btn"
            onClick={handleToggleReviewed}
            className={`flex-1 py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              summary.isReviewed
                ? 'bg-emerald-600 text-white'
                : 'bg-[#1D72B8] text-white'
            }`}
          >
            <Check size={15} />
            <span>
              {summary.isReviewed
                ? 'Reviewed ✓'
                : summary.expenseCount === 0
                  ? 'Confirm ₹0 Spend'
                  : 'Mark Reviewed'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, Plus, Calendar, ShieldCheck } from 'lucide-react';
import { getDayCheckinSummary, markDayReviewed, unmarkDayReviewed } from '../services/habitAnalyticsService';

export default function DailyCheckinModal({
  isOpen,
  onClose,
  dateStr,
  transactions = [],
  formatCurrency = (v) => `₹${Math.round(v)}`,
  onAddExpenseForDate
}) {
  const targetDate = dateStr || new Date().toISOString().slice(0, 10);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const summary = getDayCheckinSummary(transactions, targetDate);

  const handleToggleReviewed = () => {
    if (summary.isReviewed) {
      unmarkDayReviewed(targetDate);
    } else {
      markDayReviewed(targetDate, { zeroSpendConfirmed: summary.expenseCount === 0 });
    }
    setTick((t) => t + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      data-testid="daily-checkin-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[88vh] overflow-y-auto soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 z-10 space-y-4 border border-white/40 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
              <Calendar size={16} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Daily Expense Check-in</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{targetDate}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily check-in"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Summary Card */}
        <div className="p-4 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {summary.expenseCount} expense{summary.expenseCount === 1 ? '' : 's'} logged
            </div>
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {summary.expenseCount > 0 ? formatCurrency(summary.totalSpent) : 'No entries yet'}
            </div>
          </div>
          {summary.isReviewed && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              <CheckCircle2 size={13} />
              <span>Reviewed</span>
            </span>
          )}
        </div>

        {/* Day Transactions */}
        <div className="space-y-2 max-h-56 overflow-y-auto">
          {summary.transactions.length === 0 ? (
            <div className="p-4 rounded-2xl bg-white/75 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No expenses recorded for this day</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Missing entries are not assumed to be zero spend. Add any missed expense or mark the day as reviewed.
              </p>
            </div>
          ) : (
            summary.transactions.map((tx) => (
              <div
                key={tx.id}
                className="px-3.5 py-2.5 rounded-2xl bg-white/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {tx.description || tx.category}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {tx.category} · {tx.payment_mode || 'UPI'}
                  </div>
                </div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                  {formatCurrency(Math.abs(parseFloat(tx.amount) || 0))}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              if (onAddExpenseForDate) onAddExpenseForDate(targetDate);
            }}
            className="flex-1 py-3 rounded-2xl bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} />
            <span>Add Missing Expense</span>
          </button>
          <button
            type="button"
            data-testid="daily-checkin-mark-reviewed-btn"
            onClick={handleToggleReviewed}
            className={`flex-1 py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-md ${
              summary.isReviewed
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-[#1D72B8] hover:bg-[#165c96] text-white'
            }`}
          >
            <ShieldCheck size={14} />
            <span>{summary.isReviewed ? 'Reviewed ✓' : 'Mark Day Reviewed'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

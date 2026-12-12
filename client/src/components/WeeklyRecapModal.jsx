import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, TrendingUp, TrendingDown, BarChart2, Info } from 'lucide-react';
import { computeWeeklyRecap } from '../services/habitAnalyticsService';

export default function WeeklyRecapModal({
  isOpen,
  onClose,
  transactions = [],
  formatCurrency = (v) => `₹${Math.round(v)}`
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const recap = computeWeeklyRecap(transactions);

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="weekly-recap-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-md max-h-[88dvh] overflow-y-auto soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 pb-safe z-10 space-y-4 border border-white/40 dark:border-white/10 animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
              <BarChart2 size={16} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Weekly Money Recap</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {recap.weekRange.start} to {recap.weekRange.end} (Mon–Sun)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close weekly recap"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Hero Weekly Total */}
        <div className="p-4 rounded-2xl dark-matte-card text-white space-y-1.5">
          <div className="text-[11px] text-slate-300 font-medium">This Week’s Recorded Spending</div>
          <div className="text-3xl font-extrabold tabular-nums">{formatCurrency(recap.currentTotal)}</div>
          <div className="text-[11px] text-slate-300">
            Across {recap.currentCount} expense{recap.currentCount === 1 ? '' : 's'}
          </div>
        </div>

        {/* Week-over-Week Comparison */}
        {recap.hasComparisonData ? (
          <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {recap.deltaAmount > 0 ? (
                <TrendingUp size={18} className="text-amber-500 shrink-0" />
              ) : (
                <TrendingDown size={18} className="text-emerald-500 shrink-0" />
              )}
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {recap.deltaAmount > 0
                    ? `${recap.deltaPct}% more than last week`
                    : recap.deltaAmount < 0
                    ? `${Math.abs(recap.deltaPct)}% less than last week`
                    : 'Same as last week'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Last week: {formatCurrency(recap.prevTotal)} ({recap.prevCount} entries)
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Info size={15} className="text-[#1D72B8] shrink-0 mt-0.5" />
            <span>{recap.insufficientReason}</span>
          </div>
        )}

        {/* Top Category & Breakdown */}
        {recap.topCategory ? (
          <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Top Category</span>
              <span className="text-xs font-extrabold text-[#1D72B8] dark:text-[#93C5FD]">
                {recap.topCategory.name} ({recap.topCategory.sharePct}%)
              </span>
            </div>
            <div className="space-y-1.5">
              {recap.categoryBreakdown.slice(0, 5).map((cat) => (
                <div key={cat.name} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300 truncate pr-2">{cat.name}</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">{formatCurrency(cat.total)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-white/80 dark:bg-white/5 text-center text-xs text-slate-500">
            No expenses logged this week yet.
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

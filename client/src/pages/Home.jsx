import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Zap, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import useCountUp from '../hooks/useCountUp';
import { loadSpeedChips, SPEED_CHIPS_EVENT } from '../services/speedChipsService';

export default function Home({
  dashboardData,
  reportsData,
  selectedMonth,
  animateNumbers = true,
  onQuickAddExpense,
  onViewAllCategories,
  onSetBudget,
  onManageSpeedChips,
  transactionsSlot,
  formatCurrency
}) {
  const { showToast } = useToast();
  const { t } = useLanguage();

  const animatedTotalSpent = useCountUp(dashboardData?.total_spent || 0, 520, animateNumbers);
  const animatedRemainingBudget = useCountUp(Math.abs(dashboardData?.remaining_budget || 0), 560, animateNumbers);
  const [loggingChipId, setLoggingChipId] = useState(null);

  const [hideAmounts, setHideAmounts] = useState(() => {
    try {
      return localStorage.getItem('expense_tracker_hide_amounts') === 'true';
    } catch (e) {
      return false;
    }
  });

  const [speedChips, setSpeedChips] = useState(() => loadSpeedChips());

  useEffect(() => {
    const syncChips = () => setSpeedChips(loadSpeedChips());
    window.addEventListener(SPEED_CHIPS_EVENT, syncChips);
    return () => window.removeEventListener(SPEED_CHIPS_EVENT, syncChips);
  }, []);

  const handleQuickChip = async (chip) => {
    if (loggingChipId || !onQuickAddExpense) return;
    try {
      setLoggingChipId(chip.id);
      await onQuickAddExpense({
        amount: chip.amount,
        category: chip.category,
        payment_mode: chip.paymentMode || 'UPI',
        note: chip.label,
        date: dashboardData?.today_date || new Date().toISOString().slice(0, 10)
      });
      showToast(`Logged ${chip.icon} ${chip.label} (${formatCurrency(chip.amount)})`, 'success');
    } catch (err) {
      showToast(err.message || 'Quick add failed', 'error');
    } finally {
      setLoggingChipId(null);
    }
  };

  const toggleHideAmounts = () => {
    const next = !hideAmounts;
    setHideAmounts(next);
    try {
      localStorage.setItem('expense_tracker_hide_amounts', String(next));
      window.dispatchEvent(new Event('expense_tracker_hide_amounts_changed'));
    } catch (e) {}
  };

  useEffect(() => {
    const handleSync = () => {
      try {
        setHideAmounts(localStorage.getItem('expense_tracker_hide_amounts') === 'true');
      } catch (e) {}
    };
    window.addEventListener('expense_tracker_hide_amounts_changed', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('expense_tracker_hide_amounts_changed', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  const maskAmount = (val) => {
    if (hideAmounts) return '₹ ••••••';
    return formatCurrency(val);
  };

  if (!dashboardData) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-400 text-sm">
        Loading overview...
      </div>
    );
  }

  const {
    budget = 0,
    total_spent = 0,
    remaining_budget = 0,
    percent_spent = 0,
    today_spent = 0,
    week_spent = 0,
    top_categories = []
  } = dashboardData;

  const percentSpentVal = Math.round(percent_spent * 10) / 10;
  const isOverBudget = budget > 0 && remaining_budget < 0;

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const dailySafePace = budget > 0 && remaining_budget > 0 ? Math.round(remaining_budget / daysLeft) : 0;
  const elapsedDays = Math.max(1, now.getDate());
  const dailyAverage = Math.round((total_spent || 0) / elapsedDays);

  const txCount = reportsData?.tx_count ?? dashboardData?.recent_transactions?.length ?? 0;
  const totalIncome = reportsData?.total_income || 0;
  const topPayment = reportsData?.payment_breakdown?.[0]?.mode || reportsData?.payment_breakdown?.[0]?.payment_mode || '—';

  const palette = ['#1D72B8', '#0EA5E9', '#6366F1', '#10B981', '#F59E0B'];

  return (
    <div className="space-y-5">
      {/* ROW 1: 12-Col Executive Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT (5 cols): Financial Command Card (Spend + Velocity + Budget) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#0F172A] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-5">
          {/* Spend Header & Hero Number */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('thisMonthSpend', 'Monthly Spend')}
                </span>
                <button
                  type="button"
                  onClick={toggleHideAmounts}
                  data-testid="toggle-hide-amounts"
                  aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {hideAmounts ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>

              {budget > 0 ? (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                  isOverBudget
                    ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}>
                  {isOverBudget
                    ? `Over by ${maskAmount(Math.abs(remaining_budget))}`
                    : `${maskAmount(dailySafePace)}/day pace · ${daysLeft}d left`}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetBudget && onSetBudget()}
                  className="text-xs font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  + Set budget
                </button>
              )}
            </div>

            <div className="text-[38px] font-extrabold text-[#0B1220] dark:text-white tracking-tight tabular-nums leading-none">
              {maskAmount(animatedTotalSpent)}
            </div>

            {/* Clean 3-Metric Hairline Strip */}
            <div className="grid grid-cols-3 pt-2 border-t border-slate-100 dark:border-white/[0.06] divide-x divide-slate-100 dark:divide-white/[0.06]">
              <div className="pr-3">
                <span className="text-[11px] font-medium text-slate-400 block">{t('today', 'Today')}</span>
                <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums">{maskAmount(today_spent)}</span>
              </div>
              <div className="px-3">
                <span className="text-[11px] font-medium text-slate-400 block">{t('thisWeek', 'This Week')}</span>
                <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums">{maskAmount(week_spent)}</span>
              </div>
              <div className="pl-3">
                <span className="text-[11px] font-medium text-slate-400 block">Daily Avg</span>
                <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums">{maskAmount(dailyAverage)}</span>
              </div>
            </div>
          </div>

          {/* Integrated Money-Card Budget Widget */}
          <button
            type="button"
            onClick={(e) => onSetBudget && onSetBudget(e.currentTarget.getBoundingClientRect())}
            className="relative overflow-hidden w-full rounded-2xl p-4 bg-gradient-to-br from-[#0F1B33] via-[#13284A] to-[#1D5E9E] dark:from-[#F2F6FC] dark:via-[#E3ECF8] dark:to-[#CFE0F5] text-white dark:text-[#0B1220] border border-white/15 dark:border-white/80 shadow-md hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer text-left space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/65 dark:text-[#0B1220]/60 block">
                  {isOverBudget ? 'Over Monthly Budget' : t('remainingBudget', 'Remaining Budget')}
                </span>
                <span className={`text-2xl font-extrabold tracking-tight tabular-nums block mt-0.5 ${
                  isOverBudget ? 'text-rose-300 dark:text-rose-700' : ''
                }`}>
                  {budget > 0
                    ? (isOverBudget ? `-${maskAmount(animatedRemainingBudget)}` : maskAmount(animatedRemainingBudget))
                    : 'Not Set'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 dark:bg-[#0B1220]/10 text-[11px] font-semibold">
                <span>{budget > 0 ? `Cap ${maskAmount(budget)}` : 'Configure'}</span>
                <ArrowUpRight size={12} />
              </span>
            </div>

            {budget > 0 && (
              <div className="space-y-1">
                <div className="w-full h-1.5 rounded-full bg-white/20 dark:bg-[#0B1220]/15 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isOverBudget ? 'bg-rose-400' : 'bg-white dark:bg-[#1D72B8]'
                    }`}
                    style={{ width: `${Math.min(percentSpentVal, 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-medium text-white/75 dark:text-[#0B1220]/70">
                  <span>{percentSpentVal}% used</span>
                  <span>{Math.max(0, Math.round((100 - percentSpentVal) * 10) / 10)}% left</span>
                </div>
              </div>
            )}
          </button>
        </div>

        {/* RIGHT (7 cols): Spending Breakdown & Monthly Pulse */}
        <div className="lg:col-span-7 bg-white dark:bg-[#0F172A] rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#0B1220] dark:text-white">
                  {t('topCategories', 'Where Your Money Went')}
                </h2>
                <p className="text-[11px] text-slate-400">
                  Category distribution for {selectedMonth || 'this month'}
                </p>
              </div>
              <button
                type="button"
                onClick={onViewAllCategories}
                className="text-xs font-semibold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                Manage Categories
              </button>
            </div>

            {/* Segmented Proportion Bar */}
            {top_categories && top_categories.length > 0 ? (
              <>
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden flex gap-0.5">
                  {top_categories.slice(0, 5).map((cat, idx) => (
                    <div
                      key={cat.name}
                      style={{
                        width: `${Math.max(cat.percentage || 0, 2)}%`,
                        backgroundColor: cat.color || palette[idx % palette.length]
                      }}
                      title={`${cat.name}: ${cat.percentage}%`}
                      className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                    />
                  ))}
                </div>

                {/* 2-Column Scannable Category Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {top_categories.slice(0, 4).map((cat, idx) => (
                    <div
                      key={cat.name}
                      className="rounded-xl p-3 bg-slate-50/80 dark:bg-white/[0.03] border border-slate-100 dark:border-white/[0.05] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: `${cat.color || palette[idx % palette.length]}15` }}
                          >
                            <CategoryIcon name={cat.name} icon={cat.icon} color={cat.color || palette[idx % palette.length]} size={15} />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#0B1220] dark:text-white block truncate">
                              {cat.name}
                            </span>
                            <span className="text-[10px] text-slate-400 block">
                              {cat.percentage}% share
                            </span>
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums flex-shrink-0">
                          {maskAmount(cat.total ?? cat.amount ?? 0)}
                        </span>
                      </div>
                      <div className="w-full h-1 rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(cat.percentage, 100)}%`,
                            backgroundColor: cat.color || palette[idx % palette.length]
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="rounded-xl p-8 bg-slate-50/60 dark:bg-white/[0.02] border border-dashed border-slate-200 dark:border-white/10 text-center text-xs text-slate-400">
                No spending recorded for this month yet. Use Quick Log below or + Add Expense above.
              </div>
            )}
          </div>

          {/* Bottom Analytical Strip */}
          <div className="grid grid-cols-4 pt-3 border-t border-slate-100 dark:border-white/[0.06] divide-x divide-slate-100 dark:divide-white/[0.06]">
            <div className="pr-3">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Entries</span>
              <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums">{txCount}</span>
            </div>
            <div className="px-3">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Top Mode</span>
              <span className="text-xs font-bold text-[#0B1220] dark:text-white truncate block">{topPayment}</span>
            </div>
            <div className="px-3">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Income</span>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {totalIncome > 0 ? maskAmount(totalIncome) : '—'}
              </span>
            </div>
            <div className="pl-3">
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 block">Budget Used</span>
              <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums">
                {budget > 0 ? `${percentSpentVal}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ROW 2: Pro Quick-Log Command Ribbon */}
      <div
        className="bg-white dark:bg-[#0F172A] rounded-2xl px-4 py-2.5 border border-slate-200/80 dark:border-white/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-between gap-3"
        data-testid="speed-chips-strip"
      >
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex-shrink-0 pr-1">
            <Zap size={13} className="text-[#1D72B8] dark:text-[#60A5FA]" />
            <span>Quick Log</span>
          </div>
          {speedChips.slice(0, 6).map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={Boolean(loggingChipId)}
              onClick={() => handleQuickChip(chip)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] hover:bg-blue-50/40 dark:hover:bg-blue-900/20 text-xs font-semibold text-[#0B1220] dark:text-white flex-shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <span className="text-xs">{chip.icon}</span>
              <span>{chip.label}</span>
              <span className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] tabular-nums">
                {loggingChipId === chip.id ? '...' : formatCurrency(chip.amount)}
              </span>
            </button>
          ))}
        </div>

        {onManageSpeedChips && (
          <button
            type="button"
            onClick={onManageSpeedChips}
            title="Customize Speed Chips"
            aria-label="Customize Speed Chips"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0 cursor-pointer transition-colors"
          >
            <SlidersHorizontal size={12} />
            <span>Customize</span>
          </button>
        )}
      </div>

      {/* ROW 3: Full-Width Transactions Ledger */}
      {transactionsSlot && (
        <section>
          {transactionsSlot}
        </section>
      )}
    </div>
  );
}

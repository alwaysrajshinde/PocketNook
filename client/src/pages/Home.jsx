import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, Zap, SlidersHorizontal, ArrowUpRight, CheckCircle2, Calendar, Target, CalendarClock, BarChart3 } from 'lucide-react';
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
  onOpenDailyCheckin,
  onOpenWeeklyRecap,
  onOpenCalendar,
  onOpenSavingsGoals,
  onOpenRecurring,
  transactionsSlot,
  formatCurrency
}) {
  const { showToast } = useToast();
  const { t } = useLanguage();

  const animatedTotalSpent = useCountUp(dashboardData?.total_spent || 0, 520, animateNumbers);
  const animatedRemainingBudget = useCountUp(Math.abs(dashboardData?.remaining_budget || 0), 560, animateNumbers);
  const [loggingChipId, setLoggingChipId] = useState(null);
  const loggingChipRef = React.useRef(false);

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
    window.addEventListener('expense_tracker_logout', syncChips);
    return () => {
      window.removeEventListener(SPEED_CHIPS_EVENT, syncChips);
      window.removeEventListener('expense_tracker_logout', syncChips);
    };
  }, []);

  const handleQuickChip = async (chip) => {
    if (loggingChipRef.current || loggingChipId || !onQuickAddExpense) return;
    try {
      loggingChipRef.current = true;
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
      loggingChipRef.current = false;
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
    <div className="space-y-6">
      {/* ROW 1: PocketNook Atmospheric Bento Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT (5 cols): Signature Dark-Matte Financial Command Card */}
        <div className="lg:col-span-5 dark-matte-card rounded-3xl border border-white/10 shadow-xl p-6 text-white flex flex-col justify-between gap-5 relative overflow-hidden">
          <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#1D72B8]/25 blur-3xl" />

          {/* Spend Header & Hero Number */}
          <div className="relative space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {t('thisMonthSpend', 'Monthly Spend')}
                </span>
                <button
                  type="button"
                  onClick={toggleHideAmounts}
                  data-testid="toggle-hide-amounts"
                  aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {hideAmounts ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>

              {budget > 0 ? (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  isOverBudget
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-400/25'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                }`}>
                  {isOverBudget
                    ? `Over by ${maskAmount(Math.abs(remaining_budget))}`
                    : `${maskAmount(dailySafePace)}/day pace · ${daysLeft}d left`}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSetBudget && onSetBudget()}
                  className="text-xs font-bold text-[#93C5FD] hover:underline cursor-pointer"
                >
                  + Set budget
                </button>
              )}
            </div>

            <div className="text-[40px] font-black text-white tracking-tight tabular-nums leading-none">
              {maskAmount(animatedTotalSpent)}
            </div>

            {/* Clean 3-Metric Hairline Strip */}
            <div className="grid grid-cols-3 pt-3 border-t border-white/10 divide-x divide-white/10">
              <div className="pr-3">
                <span className="text-[11px] font-medium text-slate-400 block">{t('today', 'Today')}</span>
                <span className="text-sm font-extrabold text-white tabular-nums">{maskAmount(today_spent)}</span>
              </div>
              <div className="px-3">
                <span className="text-[11px] font-medium text-slate-400 block">{t('thisWeek', 'This Week')}</span>
                <span className="text-sm font-extrabold text-white tabular-nums">{maskAmount(week_spent)}</span>
              </div>
              <div className="pl-3">
                <span className="text-[11px] font-medium text-slate-400 block">Daily Avg</span>
                <span className="text-sm font-extrabold text-sky-300 tabular-nums">{maskAmount(dailyAverage)}</span>
              </div>
            </div>
          </div>

          {/* Integrated Budget Target Widget */}
          <button
            type="button"
            onClick={(e) => onSetBudget && onSetBudget(e.currentTarget.getBoundingClientRect())}
            className="relative overflow-hidden w-full rounded-2xl p-4 bg-white/[0.07] hover:bg-white/[0.11] border border-white/12 active:scale-[0.99] transition-all cursor-pointer text-left space-y-2.5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {isOverBudget ? 'Over Monthly Budget' : t('remainingBudget', 'Remaining Budget')}
                </span>
                <span className={`text-2xl font-black tracking-tight tabular-nums block mt-0.5 ${
                  isOverBudget ? 'text-rose-300' : 'text-emerald-300'
                }`}>
                  {budget > 0
                    ? (isOverBudget ? `-${maskAmount(animatedRemainingBudget)}` : maskAmount(animatedRemainingBudget))
                    : 'Not Set'}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-sky-200">
                <span>{budget > 0 ? `Cap ${maskAmount(budget)}` : 'Configure'}</span>
                <ArrowUpRight size={12} />
              </span>
            </div>

            {budget > 0 && (
              <div className="space-y-1.5">
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isOverBudget ? 'bg-rose-400' : 'bg-gradient-to-r from-[#1D72B8] via-[#38BDF8] to-[#34D399]'
                    }`}
                    style={{ width: `${Math.min(percentSpentVal, 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                  <span>{percentSpentVal}% used</span>
                  <span>{Math.max(0, Math.round((100 - percentSpentVal) * 10) / 10)}% left</span>
                </div>
              </div>
            )}
          </button>
        </div>

        {/* RIGHT (7 cols): Frosted Spending Breakdown Card */}
        <div className="lg:col-span-7 bg-white/95 dark:bg-[#0F172A]/95 rounded-3xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm p-6 flex flex-col justify-between gap-4">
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

      {/* ROW 2: Pro Quick-Log + Habit & Planning Command Ribbon */}
      <div
        className="bg-white/95 dark:bg-[#0F172A]/95 rounded-3xl px-4 py-3 border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-wrap items-center justify-between gap-3"
        data-testid="speed-chips-strip"
      >
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 flex-shrink-0 pr-1">
            <Zap size={13} className="text-[#1D72B8] dark:text-[#60A5FA]" />
            <span>Quick Log</span>
          </div>
          {speedChips.slice(0, 5).map((chip) => (
            <button
              key={chip.id}
              type="button"
              disabled={Boolean(loggingChipId)}
              onClick={() => handleQuickChip(chip)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] hover:bg-blue-50/40 dark:hover:bg-blue-900/20 text-xs font-semibold text-[#0B1220] dark:text-white flex-shrink-0 cursor-pointer active:scale-95 transition-all"
            >
              <span className="text-xs">{chip.icon}</span>
              <span>{chip.label}</span>
              <span className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] tabular-nums">
                {loggingChipId === chip.id ? '...' : formatCurrency(chip.amount)}
              </span>
            </button>
          ))}
          {onManageSpeedChips && (
            <button
              type="button"
              onClick={onManageSpeedChips}
              title="Customize Speed Chips"
              aria-label="Customize Speed Chips"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0 cursor-pointer transition-colors"
            >
              <SlidersHorizontal size={11} />
              <span>Edit</span>
            </button>
          )}
        </div>

        {/* Habit & Planning Shortcuts on Web */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {onOpenDailyCheckin && (
            <button
              type="button"
              onClick={onOpenDailyCheckin}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1D72B8]/10 hover:bg-[#1D72B8]/20 text-[#1D72B8] dark:text-[#93C5FD] text-[11px] font-bold cursor-pointer transition-colors"
            >
              <CheckCircle2 size={12} />
              <span>Check-in</span>
            </button>
          )}
          {onOpenWeeklyRecap && (
            <button
              type="button"
              onClick={onOpenWeeklyRecap}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <BarChart3 size={12} />
              <span>Weekly Recap</span>
            </button>
          )}
          {onOpenCalendar && (
            <button
              type="button"
              onClick={onOpenCalendar}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200/70 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <Calendar size={12} />
              <span>Calendar</span>
            </button>
          )}
          {onOpenSavingsGoals && (
            <button
              type="button"
              onClick={onOpenSavingsGoals}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <Target size={12} />
              <span>Goals</span>
            </button>
          )}
          {onOpenRecurring && (
            <button
              type="button"
              onClick={onOpenRecurring}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-bold cursor-pointer transition-colors"
            >
              <CalendarClock size={12} />
              <span>Bills</span>
            </button>
          )}
        </div>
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

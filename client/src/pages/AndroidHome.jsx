import React, { useState, useEffect } from 'react';
import { ChevronRight, Eye, EyeOff, Wallet, Zap, CheckCircle2, Calendar, Target, CalendarClock } from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import useCountUp from '../hooks/useCountUp';
import { loadSpeedChips, SPEED_CHIPS_EVENT } from '../services/speedChipsService';
import { getReviewedDates } from '../services/habitAnalyticsService';

export default function AndroidHome({
  dashboardData,
  selectedMonth,
  animateNumbers = true,
  onOpenAddExpense,
  onQuickAddExpense,
  onViewAllCategories,
  onSetBudget,
  onManageSpeedChips,
  onOpenWhatsAppAssistant,
  onOpenDailyCheckin,
  onOpenWeeklyRecap,
  onOpenCalendar,
  onOpenSavingsGoals,
  onOpenRecurring,
  formatCurrency
}) {
  const { t } = useLanguage();
  const { showToast } = useToast();

  const [hideAmounts, setHideAmounts] = useState(() => {
    try {
      return localStorage.getItem('expense_tracker_hide_amounts') === 'true';
    } catch (e) {
      return false;
    }
  });

  const [loggingChipId, setLoggingChipId] = useState(null);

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
        description: chip.label,
        category: chip.category || 'Food & Dining',
        payment_mode: chip.paymentMode || 'UPI',
        date: new Date().toISOString().slice(0, 10),
        is_refund: false,
        isSpeedChip: true
      });
    } catch (err) {
      showToast(err.message || 'Failed to log expense', 'error');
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

  const animatedTotalSpent = useCountUp(dashboardData?.total_spent || 0, 520, animateNumbers);
  const animatedRemainingBudget = useCountUp(Math.abs(dashboardData?.remaining_budget || 0), 560, animateNumbers);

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

  // PocketNook Daily Safe-Pace calculation
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const dailySafePace = budget > 0 && remaining_budget > 0 ? Math.round(remaining_budget / daysLeft) : 0;

  return (
    <div className="space-y-4 px-4 pb-4 pt-2">
      {/* 1. OPEN ATMOSPHERIC HERO + POCKETNOOK SAFE-PACE PILL */}
      <section className="pt-2 pb-1 text-center space-y-2">
        <div className="inline-flex items-center justify-center gap-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {t('thisMonthSpend', 'This Month Spend')}
          </span>
          <button
            type="button"
            onClick={toggleHideAmounts}
            data-testid="toggle-hide-amounts"
            aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
          >
            {hideAmounts ? <EyeOff size={13} /> : <Eye size={13} />}
          </button>
        </div>

        <div className="text-[40px] font-extrabold text-[#0B1220] dark:text-white tracking-tight tabular-nums leading-none">
          {maskAmount(animatedTotalSpent)}
        </div>

        <div>
          {budget > 0 ? (
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold ${
              isOverBudget
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'bg-white/75 dark:bg-white/10 text-slate-700 dark:text-slate-200'
            }`}>
              {isOverBudget
                ? `Over budget by ${maskAmount(Math.abs(remaining_budget))}`
                : `${maskAmount(dailySafePace)}/day safe pace · ${daysLeft}d left`}
            </span>
          ) : (
            <button
              type="button"
              onClick={onSetBudget}
              className="text-xs font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer"
            >
              + Set monthly budget
            </button>
          )}
        </div>
      </section>

      {/* 2. MONEY-CARD STYLE REMAINING BUDGET CARD */}
      <button
        type="button"
        onClick={(e) => onSetBudget && onSetBudget(e.currentTarget.getBoundingClientRect())}
        className="relative overflow-hidden w-full rounded-[22px] p-5 bg-gradient-to-br from-[#0F1B33] via-[#13284A] to-[#1D5E9E] dark:from-[#F2F6FC] dark:via-[#E3ECF8] dark:to-[#CFE0F5] text-white dark:text-[#0B1220] border border-white/15 dark:border-white/80 shadow-[0_14px_30px_-10px_rgba(15,27,51,0.45)] dark:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] hover:scale-[1.01] active:scale-[0.97] transition-transform duration-150 cursor-pointer text-left space-y-4"
      >
        {/* Subtle metallic card sheen */}
        <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 rounded-full bg-white/10 dark:bg-[#1D72B8]/15 blur-2xl" />

        {/* Card Top Row: EMV Chip + Brand + Status */}
        <div className="relative flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* EMV Chip */}
            <div className="w-8 h-6 rounded-md bg-gradient-to-br from-amber-200 via-amber-300 to-amber-500/90 border border-white/30 shadow-inner flex items-center justify-center flex-shrink-0">
              <div className="w-4 h-3 border border-amber-700/35 rounded-[2px]" />
            </div>
            <span className="text-[10px] font-bold tracking-[0.14em] uppercase text-white/75 dark:text-[#0B1220]/65 truncate">
              {budget > 0 ? t('remainingBudget', 'Remaining Budget') : t('monthlyBudget', 'Monthly Budget')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {budget > 0 && (
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-xs ${
                isOverBudget
                  ? 'bg-rose-500/25 text-rose-200 dark:bg-rose-500/15 dark:text-rose-700'
                  : percentSpentVal >= 80
                  ? 'bg-amber-400/25 text-amber-100 dark:bg-amber-500/15 dark:text-amber-700'
                  : 'bg-emerald-400/20 text-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-700'
              }`}>
                {isOverBudget ? 'Over Limit' : percentSpentVal >= 80 ? 'Near Limit' : 'On Track'}
              </span>
            )}
            <ChevronRight size={15} className="text-white/60 dark:text-[#0B1220]/50" />
          </div>
        </div>

        {/* Card Middle Row: Balance */}
        <div className="relative flex items-baseline justify-between gap-2">
          <span className={`text-3xl font-extrabold tracking-tight tabular-nums ${
            isOverBudget ? 'text-rose-300 dark:text-rose-600' : 'text-white dark:text-[#0B1220]'
          }`}>
            {budget > 0
              ? (isOverBudget ? `-${maskAmount(animatedRemainingBudget)}` : maskAmount(animatedRemainingBudget))
              : 'Set Budget'}
          </span>
          {budget > 0 && (
            <span className="text-xs font-semibold text-white/65 dark:text-[#0B1220]/60 tabular-nums">
              / {maskAmount(budget)}
            </span>
          )}
        </div>

        {/* Card Bottom Row: Progress + Card Footer */}
        {budget > 0 ? (
          <div className="relative space-y-2 pt-0.5">
            <div className="w-full h-1.5 rounded-full bg-white/15 dark:bg-[#0B1220]/12 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  percentSpentVal >= 100
                    ? 'bg-rose-400 dark:bg-rose-500'
                    : percentSpentVal >= 80
                    ? 'bg-amber-300 dark:bg-amber-500'
                    : 'bg-sky-300 dark:bg-[#1D72B8]'
                }`}
                style={{ width: `${Math.min(percentSpentVal, 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-semibold text-white/70 dark:text-[#0B1220]/60">
              <span className="font-mono tracking-wider">•••• {selectedMonth || 'BUDGET'}</span>
              <span className="tabular-nums">
                {percentSpentVal}% used · {Math.max(0, Math.round((100 - percentSpentVal) * 10) / 10)}% left
              </span>
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-between text-[11px] font-semibold text-white/75 dark:text-[#0B1220]/65">
            <span className="font-mono tracking-wider">•••• POCKETNOOK</span>
            <span>Tap to configure limit</span>
          </div>
        )}
      </button>

      {/* 3. TODAY & THIS WEEK COMPACT PILL STRIP */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white dark:bg-[#111B2E] rounded-2xl px-3.5 py-2.5 border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center justify-between gap-1.5 min-w-0">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">{t('today', 'Today')}</span>
          <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums truncate">{maskAmount(today_spent)}</span>
        </div>
        <button
          type="button"
          onClick={onOpenWeeklyRecap}
          data-testid="home-weekly-recap-card"
          className="bg-white dark:bg-[#111B2E] rounded-2xl px-3.5 py-2.5 border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center justify-between gap-1.5 min-w-0 text-left hover:border-[#1D72B8]/50 transition-colors cursor-pointer"
        >
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">{t('thisWeek', 'This Week')}</span>
          <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums flex items-center gap-0.5 min-w-0">
            <span className="truncate">{maskAmount(week_spent)}</span>
            <ChevronRight size={13} className="text-[#1D72B8] shrink-0" />
          </span>
        </button>
      </div>

      {/* 4. SLIM 1-TAP SPEED CHIPS STRIP */}
      <div className="flex items-center gap-2 overflow-x-auto py-0.5 scrollbar-none" data-testid="speed-chips-strip">
        <button
          type="button"
          onClick={onManageSpeedChips}
          className="w-7 h-7 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] flex items-center justify-center flex-shrink-0 text-[#1D72B8] dark:text-blue-400 shadow-xs cursor-pointer active:scale-95 transition-all"
          title="Customize Speed Chips"
          aria-label="Customize Speed Chips"
        >
          <Zap size={12} strokeWidth={2.4} />
        </button>
        {speedChips.slice(0, 6).map((chip) => (
          <button
            key={chip.id}
            type="button"
            disabled={Boolean(loggingChipId)}
            onClick={() => handleQuickChip(chip)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] text-xs font-semibold text-[#0B1220] dark:text-white shadow-xs flex-shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            <span className="text-xs">{chip.icon}</span>
            <span>{chip.label}</span>
            <span className="text-[11px] font-bold text-[#1D72B8] dark:text-blue-400 tabular-nums">
              {loggingChipId === chip.id ? '...' : formatCurrency(chip.amount)}
            </span>
          </button>
        ))}
        {onManageSpeedChips && (
          <button
            type="button"
            onClick={onManageSpeedChips}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-100/90 dark:bg-white/5 border border-dashed border-slate-300 dark:border-white/15 hover:border-[#1D72B8] text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0 cursor-pointer active:scale-95 transition-all"
            title="Edit or auto-detect Speed Chips"
          >
            <span>Edit</span>
          </button>
        )}
      </div>

      {/* 4B. DAILY CHECK-IN, CALENDAR, GOALS & RECURRING QUICK TILES */}
      {(() => {
        const todayStr = new Date().toISOString().slice(0, 10);
        const isTodayReviewed = Boolean(getReviewedDates()[todayStr]);
        return (
          <div className="grid grid-cols-2 gap-2" data-testid="home-habit-tools-grid">
            {onOpenDailyCheckin && (
              <button
                type="button"
                onClick={onOpenDailyCheckin}
                data-testid="home-daily-checkin-tile"
                className="h-full p-3 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center gap-2.5 text-left hover:border-[#1D72B8]/50 transition-colors cursor-pointer"
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  isTodayReviewed ? 'bg-emerald-500/15 text-emerald-600' : 'bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#93C5FD]'
                }`}>
                  <CheckCircle2 size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">Daily Check-in</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {isTodayReviewed ? 'Today reviewed ✓' : 'Review today'}
                  </div>
                </div>
              </button>
            )}

            {onOpenCalendar && (
              <button
                type="button"
                onClick={onOpenCalendar}
                data-testid="home-calendar-tile"
                className="h-full p-3 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center gap-2.5 text-left hover:border-[#1D72B8]/50 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  <Calendar size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">Activity Calendar</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Track daily streak</div>
                </div>
              </button>
            )}

            {onOpenSavingsGoals && (
              <button
                type="button"
                onClick={onOpenSavingsGoals}
                data-testid="home-savings-goals-tile"
                className="h-full p-3 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center gap-2.5 text-left hover:border-[#1D72B8]/50 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Target size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">Savings Goals</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Targets &amp; progress</div>
                </div>
              </button>
            )}

            {onOpenRecurring && (
              <button
                type="button"
                onClick={onOpenRecurring}
                data-testid="home-recurring-tile"
                className="h-full p-3 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center gap-2.5 text-left hover:border-[#1D72B8]/50 transition-colors cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <CalendarClock size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">Recurring &amp; Bills</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Auto-detected repeats</div>
                </div>
              </button>
            )}
          </div>
        );
      })()}

      {/* 5. WHERE YOUR MONEY WENT (Top Spending Categories Insight) */}
      <section className="space-y-2.5 pt-0.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-bold text-[#0B1220] dark:text-white">
            {t('topCategories', 'Where Your Money Went')}
          </h2>
          <button
            type="button"
            onClick={onViewAllCategories}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#1D72B8] dark:hover:text-blue-400 transition-colors cursor-pointer"
          >
            {t('manage', 'Manage')}
          </button>
        </div>

        {top_categories && top_categories.length > 0 ? (
          <div className="space-y-2">
            {top_categories.slice(0, 4).map((cat) => (
              <div
                key={cat.name}
                className="bg-white dark:bg-[#111B2E] rounded-2xl p-3.5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: `${cat.color || '#1D72B8'}15` }}
                    >
                      <CategoryIcon name={cat.name} icon={cat.icon} color={cat.color || '#1D72B8'} size={17} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-[#0B1220] dark:text-white block truncate">
                        {cat.name}
                      </span>
                      <span className="text-[11px] text-slate-400 block">
                        {cat.percentage}% of spending
                      </span>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#0B1220] dark:text-white tabular-nums flex-shrink-0">
                    {maskAmount(cat.total ?? cat.amount ?? 0)}
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#1D72B8] transition-all duration-500"
                    style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-6 border border-slate-200/80 dark:border-white/10 text-center space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No spending recorded for this month yet.
            </p>
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="px-4 py-2 rounded-full bg-[#1D72B8] text-white text-xs font-semibold cursor-pointer"
            >
              + Add First Transaction
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

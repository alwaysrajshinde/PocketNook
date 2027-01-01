import React, { useState, useEffect } from 'react';
import { ChevronRight, Eye, EyeOff, Wallet, Zap, Plus, CheckCircle2, Calendar, Target, CalendarClock } from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import useCountUp from '../hooks/useCountUp';
import { loadSpeedChips, SPEED_CHIPS_EVENT } from '../services/speedChipsService';
import { getReviewedDates } from '../services/habitAnalyticsService';
import { loadHomeCustomization, HOME_CUSTOMIZATION_EVENT } from '../services/homeCustomizationService';
import { getLocalDateStr } from '../utils/localDate';
import {
  loadCycleStartDay,
  getCycleDateRange,
  getCurrentCycleMonthKey,
  BUDGET_CYCLE_EVENT
} from '../utils/budgetCycle';
import {
  APP_UPDATE_EVENT,
  getPersistedUpdateState,
  downloadAndStageAppUpdate,
  applyStagedBundleNow,
  openNativeApkDownload
} from '../services/appUpdateService';

export default function AndroidHome({
  dashboardData,
  selectedMonth,
  animateNumbers = true,
  onOpenAddExpense,
  onQuickAddExpense,
  onEditTransaction,
  onViewAllTransactions,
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
  const loggingChipRef = React.useRef(false);
  const [loggedChipId, setLoggedChipId] = useState(null);

  const [speedChips, setSpeedChips] = useState(() => loadSpeedChips());
  const [homePrefs, setHomePrefs] = useState(() => loadHomeCustomization());
  const [cycleStartDay, setCycleStartDay] = useState(() => loadCycleStartDay());
  const [updateState, setUpdateState] = useState(() => getPersistedUpdateState());

  useEffect(() => {
    const syncUpdate = (e) => setUpdateState(e?.detail || getPersistedUpdateState());
    window.addEventListener(APP_UPDATE_EVENT, syncUpdate);
    return () => window.removeEventListener(APP_UPDATE_EVENT, syncUpdate);
  }, []);

  useEffect(() => {
    const syncChips = () => setSpeedChips(loadSpeedChips());
    const syncHomePrefs = () => setHomePrefs(loadHomeCustomization());
    const syncCycle = () => setCycleStartDay(loadCycleStartDay());
    const syncAll = () => {
      syncChips();
      syncHomePrefs();
      syncCycle();
    };
    window.addEventListener(SPEED_CHIPS_EVENT, syncChips);
    window.addEventListener(HOME_CUSTOMIZATION_EVENT, syncHomePrefs);
    window.addEventListener(BUDGET_CYCLE_EVENT, syncCycle);
    window.addEventListener('expense_tracker_logout', syncAll);
    return () => {
      window.removeEventListener(SPEED_CHIPS_EVENT, syncChips);
      window.removeEventListener(HOME_CUSTOMIZATION_EVENT, syncHomePrefs);
      window.removeEventListener(BUDGET_CYCLE_EVENT, syncCycle);
      window.removeEventListener('expense_tracker_logout', syncAll);
    };
  }, []);

  const handleQuickChip = async (chip) => {
    if (loggingChipRef.current || loggingChipId || !onQuickAddExpense) return;
    try {
      loggingChipRef.current = true;
      setLoggingChipId(chip.id);
      await onQuickAddExpense({
        amount: chip.amount,
        description: chip.label,
        category: chip.category || 'Food & Dining',
        payment_mode: chip.paymentMode || 'UPI',
        date: getLocalDateStr(),
        is_refund: false,
        isSpeedChip: true
      });
      setLoggedChipId(chip.id);
      setTimeout(() => {
        setLoggedChipId((prev) => (prev === chip.id ? null : prev));
      }, 1100);
    } catch (err) {
      showToast(err.message || 'Failed to log expense', 'error');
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
    recent_transactions = []
  } = dashboardData;

  const percentSpentVal = Math.round(percent_spent * 10) / 10;
  const isOverBudget = budget > 0 && remaining_budget < 0;

  // PocketNook Daily Safe-Pace calculation (respects custom salary/budget cycle)
  const now = new Date();
  const todayStr = getLocalDateStr(now);
  const currentCycleKey = getCurrentCycleMonthKey(cycleStartDay, now);
  const activeCycleKey = selectedMonth || currentCycleKey;
  const isCurrentActiveMonth = activeCycleKey === currentCycleKey;
  const cycleRange = getCycleDateRange(activeCycleKey, cycleStartDay);
  const endParts = cycleRange.end.split('-').map((v) => parseInt(v, 10));
  const endDateObj = new Date(endParts[0], endParts[1] - 1, endParts[2]);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.max(1, Math.round((endDateObj - todayMidnight) / 86400000) + 1);
  const dailySafePace = isCurrentActiveMonth && budget > 0 && remaining_budget > 0 ? Math.round(remaining_budget / daysLeft) : 0;

  const showUpdateBar = ['update_available', 'downloading', 'ready_to_install', 'native_update_required'].includes(updateState?.status);
  const updateVer = updateState?.stagedVersion || updateState?.latestVersion || '';
  const updateMb = updateState?.sizeBytes > 0 ? `${(updateState.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : '~1.8 MB';

  const handleUpdateBarAction = async () => {
    if (updateState?.status === 'downloading') return;
    if (updateState?.status === 'ready_to_install' && updateState?.stagedBundleId) {
      await applyStagedBundleNow(updateState.stagedBundleId);
      return;
    }
    if (updateState?.status === 'native_update_required') {
      await openNativeApkDownload(updateState.apkUrl);
      return;
    }
    if (updateState?.status === 'update_available') {
      await downloadAndStageAppUpdate({ applyImmediately: false });
    }
  };

  return (
    <div className="space-y-5 px-4 pb-4 pt-2">
      {showUpdateBar && (
        <div
          data-testid="home-ota-update-bar"
          className="rounded-2xl bg-white dark:bg-[#141418] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5 shadow-xs flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-[13px] font-bold text-[#0B1220] dark:text-white truncate">
              {updateState.status === 'downloading'
                ? 'Updating...'
                : updateState.status === 'ready_to_install'
                  ? 'Ready to restart'
                  : updateState.status === 'native_update_required'
                    ? `App update required${updateVer ? ` · v${updateVer}` : ''}`
                    : `Update available${updateVer ? ` · v${updateVer}` : ''}`}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {updateState.status === 'downloading'
                ? `Downloading ${updateMb}${updateState.progress > 0 ? ` (${updateState.progress}%)` : ''} · ~4 sec left`
                : updateState.status === 'ready_to_install'
                  ? `Tap Restart to apply${updateVer ? ` v${updateVer}` : ''}`
                  : updateState.status === 'native_update_required'
                    ? 'New Android APK available'
                    : `${updateMb} · Takes ~5 sec`}
            </div>
          </div>
          <button
            type="button"
            disabled={updateState.status === 'downloading'}
            onClick={handleUpdateBarAction}
            className="px-3.5 py-1.5 rounded-full bg-[#1D72B8] dark:bg-[#38BDF8] text-white dark:text-[#09090B] text-xs font-bold whitespace-nowrap cursor-pointer active:scale-95 transition-transform disabled:opacity-60 shrink-0"
          >
            {updateState.status === 'downloading'
              ? '...'
              : updateState.status === 'ready_to_install'
                ? 'Restart'
                : updateState.status === 'native_update_required'
                  ? 'Download'
                  : 'Update'}
          </button>
        </div>
      )}

      {/* 1. OPEN ATMOSPHERIC HERO + POCKETNOOK SAFE-PACE PILL */}
      <section className="pt-2 pb-2 text-center space-y-2.5">
        <div className="inline-flex items-center justify-center gap-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {cycleRange.isCustom ? `${cycleRange.shortLabel} Spend` : t('thisMonthSpend', 'This Month Spend')}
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

        <div>
          <button
            type="button"
            onClick={(e) => onSetBudget && onSetBudget(e.currentTarget.getBoundingClientRect())}
            aria-label="Open monthly budget card"
            className="mx-auto block text-[40px] font-extrabold text-[#0B1220] dark:text-white tracking-tight tabular-nums leading-none cursor-pointer active:scale-[0.98] transition-transform"
          >
            {maskAmount(animatedTotalSpent)}
          </button>
        </div>

        {budget > 0 ? (
          <button
            type="button"
            onClick={(e) => onSetBudget && onSetBudget(e.currentTarget.getBoundingClientRect())}
            className="mx-auto flex flex-col items-center gap-2 pt-1 group cursor-pointer active:scale-[0.98] transition-transform"
          >
            <div className="w-56 h-1.5 rounded-full bg-slate-200/90 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  percentSpentVal >= 100
                    ? 'bg-rose-500'
                    : percentSpentVal >= 80
                    ? 'bg-amber-400'
                    : 'bg-[#1D72B8] dark:bg-[#60A5FA]'
                }`}
                style={{ width: `${Math.min(percentSpentVal, 100)}%` }}
              />
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              <span className={`font-semibold ${isOverBudget ? 'text-rose-600 dark:text-rose-400' : 'text-[#0B1220] dark:text-white'}`}>
                {isOverBudget
                  ? `Over by ${maskAmount(Math.abs(remaining_budget))}`
                  : `${maskAmount(animatedRemainingBudget)} left`}
              </span>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span>
                {isOverBudget || !isCurrentActiveMonth
                  ? `of ${maskAmount(budget)}`
                  : `${maskAmount(dailySafePace)}/day pace`}
              </span>
              <ChevronRight size={13} className="text-slate-400 group-hover:text-[#1D72B8] dark:group-hover:text-[#60A5FA] transition-colors" />
            </div>
          </button>
        ) : (
          <div>
            <button
              type="button"
              onClick={onSetBudget}
              className="text-xs font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer"
            >
              + Set monthly budget
            </button>
          </div>
        )}
      </section>

      {/* 2. TODAY & THIS WEEK COMPACT PILL STRIP */}
      {homePrefs.showTodayWeekStrip && (
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl px-2.5 sm:px-3.5 py-2.5 border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center justify-between gap-1 min-w-0">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">{t('today', 'Today')}</span>
            <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums whitespace-nowrap">{maskAmount(today_spent)}</span>
          </div>
          <button
            type="button"
            onClick={onOpenWeeklyRecap}
            data-testid="home-weekly-recap-card"
            className="bg-white dark:bg-[#111B2E] rounded-2xl px-2.5 sm:px-3.5 py-2.5 border border-slate-200/80 dark:border-white/10 shadow-xs flex items-center justify-between gap-1 min-w-0 text-left hover:border-[#1D72B8]/50 active:scale-[0.97] transition-all duration-100 cursor-pointer touch-manipulation"
          >
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">{t('thisWeek', 'This Week')}</span>
            <span className="text-xs font-bold text-[#0B1220] dark:text-white tabular-nums flex items-center gap-0.5 shrink-0">
              <span>{maskAmount(week_spent)}</span>
              <ChevronRight size={13} className="text-[#1D72B8] shrink-0" />
            </span>
          </button>
        </div>
      )}

      {/* 3. SLIM 1-TAP SPEED CHIPS STRIP */}
      {homePrefs.showSpeedChips && (
        <div className="flex items-center gap-2 overflow-x-auto py-0.5 scrollbar-none" data-testid="speed-chips-strip">
        {onManageSpeedChips && (
          <button
            type="button"
            onClick={onManageSpeedChips}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] flex items-center justify-center flex-shrink-0 text-[#1D72B8] dark:text-[#60A5FA] shadow-xs cursor-pointer active:scale-95 transition-all"
            title="Customize Speed Chips"
            aria-label="Customize Speed Chips"
          >
            <Zap size={13} strokeWidth={2.4} />
          </button>
        )}
        {speedChips.slice(0, 6).map((chip) => {
          const isJustLogged = loggedChipId === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              disabled={Boolean(loggingChipId)}
              onClick={() => handleQuickChip(chip)}
              className={`flex items-center gap-1.5 px-3 min-h-[36px] py-1.5 rounded-full border text-xs font-semibold shadow-xs flex-shrink-0 cursor-pointer active:scale-95 transition-all duration-200 ${
                isJustLogged
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 scale-[1.03]'
                  : 'bg-white dark:bg-[#111B2E] border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] text-[#0B1220] dark:text-white'
              }`}
            >
              <span className="text-xs leading-none">{isJustLogged ? '✓' : chip.icon}</span>
              <span>{isJustLogged ? 'Added' : chip.label}</span>
              <span className={`text-[11px] font-bold tabular-nums ${
                isJustLogged ? 'text-emerald-600 dark:text-emerald-300' : 'text-[#1D72B8] dark:text-[#60A5FA]'
              }`}>
                {loggingChipId === chip.id ? '...' : formatCurrency(chip.amount)}
              </span>
            </button>
          );
        })}
        </div>
      )}

      {/* 4. COMPACT 4-COLUMN QUICK TOOLS DOCK */}
      {(() => {
        const todayStr = getLocalDateStr();
        const isTodayReviewed = Boolean(getReviewedDates()[todayStr]);
        const toolsById = {
          checkin: onOpenDailyCheckin && {
            key: 'checkin',
            testId: 'home-daily-checkin-tile',
            label: 'Check-in',
            icon: CheckCircle2,
            onClick: onOpenDailyCheckin,
            badgeClass: isTodayReviewed
              ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
              : 'bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#60A5FA]',
            dot: !isTodayReviewed,
            done: isTodayReviewed
          },
          calendar: onOpenCalendar && {
            key: 'calendar',
            testId: 'home-calendar-tile',
            label: 'Calendar',
            icon: Calendar,
            onClick: onOpenCalendar,
            badgeClass: 'bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#60A5FA]'
          },
          goals: onOpenSavingsGoals && {
            key: 'goals',
            testId: 'home-savings-goals-tile',
            label: 'Goals',
            icon: Target,
            onClick: onOpenSavingsGoals,
            badgeClass: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
          },
          bills: onOpenRecurring && {
            key: 'recurring',
            testId: 'home-recurring-tile',
            label: 'Bills',
            icon: CalendarClock,
            onClick: onOpenRecurring,
            badgeClass: 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
          }
        };
        const order = Array.isArray(homePrefs.quickToolsOrder) ? homePrefs.quickToolsOrder : ['checkin', 'calendar', 'goals', 'bills'];
        const quickTools = order
          .filter((id) => homePrefs.quickTools?.[id] !== false)
          .map((id) => toolsById[id])
          .filter(Boolean);

        if (quickTools.length === 0) return null;

        return (
          <div
            className={`grid gap-2 ${
              quickTools.length === 1 ? 'grid-cols-1' :
              quickTools.length === 2 ? 'grid-cols-2' :
              quickTools.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
            }`}
            data-testid="home-habit-tools-grid"
          >
            {quickTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.key}
                  type="button"
                  onClick={tool.onClick}
                  data-testid={tool.testId}
                  className="relative py-2.5 px-1.5 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs flex flex-col items-center justify-center gap-1.5 hover:border-[#1D72B8]/50 active:scale-[0.96] transition-all duration-100 cursor-pointer touch-manipulation"
                >
                  {tool.dot && (
                    <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-[#1D72B8] dark:bg-[#60A5FA]" />
                  )}
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${tool.badgeClass}`}>
                    <Icon size={17} strokeWidth={2.1} />
                  </div>
                  <span className="text-[11px] font-semibold text-[#0B1220] dark:text-slate-100 truncate max-w-full">
                    {tool.done ? 'Reviewed' : tool.label}
                  </span>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* 5. LATEST ENTRIES (Simple Passbook Preview) */}
      <section className="space-y-2.5 pt-0.5">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-bold text-[#0B1220] dark:text-white">
            Latest Entries
          </h2>
          {onViewAllTransactions && (
            <button
              type="button"
              onClick={onViewAllTransactions}
              className="py-1 px-2 -mr-2 text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:opacity-80 transition-opacity cursor-pointer inline-flex items-center gap-0.5"
            >
              <span>Passbook</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>

        {recent_transactions && recent_transactions.length > 0 ? (
          <div className="bg-white dark:bg-[#111B2E] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {recent_transactions.slice(0, 3).map((tx) => {
              const isCredit = Boolean(tx.amount < 0 || tx.is_refund);
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => (onEditTransaction ? onEditTransaction(tx) : onViewAllTransactions && onViewAllTransactions())}
                  className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${tx.color || '#1D72B8'}18` }}
                    >
                      <CategoryIcon name={tx.category} icon={tx.icon} color={tx.color || '#1D72B8'} size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#0B1220] dark:text-white truncate">
                        {tx.description || tx.category}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {tx.category} · {tx.date}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-[13px] font-extrabold tabular-nums ${
                      isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B1220] dark:text-white'
                    }`}>
                      {isCredit ? `+${maskAmount(Math.abs(tx.amount))}` : `-${maskAmount(tx.amount)}`}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {tx.payment_mode || 'UPI'}
                    </div>
                  </div>
                </button>
              );
            })}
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

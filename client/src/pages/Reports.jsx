import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Search
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import { getYearlyReports, getLocalTransactions } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { getLocalMonthKey } from '../utils/localDate';
import { compareTransactionsNewestFirst } from '../utils/txSort';
import {
  getCycleDateRange,
  getCurrentCycleMonthKey,
  isDateInCycle,
  loadCycleStartDay,
  BUDGET_CYCLE_EVENT
} from '../utils/budgetCycle';

const PALETTE = ['#1D72B8', '#10B981', '#6366F1', '#F59E0B', '#EC4899', '#0EA5E9', '#8B5CF6'];

function InlinePreviewPanel({
  filterName,
  scope,
  onScopeChange,
  monthLabel,
  transactions,
  total,
  monthTotalSpent,
  formatCurrency
}) {
  const avgTx = transactions.length > 0 ? total / transactions.length : 0;
  const sharePct =
    scope === 'month' && monthTotalSpent > 0
      ? Math.min(100, Math.round((total / monthTotalSpent) * 100))
      : null;

  return (
    <div
      data-testid="reports-inpage-preview"
      onClick={(e) => e.stopPropagation()}
      className="mt-3 pt-3 border-t border-slate-100 dark:border-white/10 space-y-2.5 animate-fade-in"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-white/10">
          <button
            type="button"
            onClick={() => onScopeChange('month')}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              scope === 'month'
                ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            {monthLabel}
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('all')}
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              scope === 'all'
                ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs'
                : 'text-slate-500 dark:text-slate-300'
            }`}
          >
            All Time
          </button>
        </div>

        <div className="text-right">
          <span className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums block">
            {formatCurrency(total)}
          </span>
          <span className="text-[11px] text-slate-400">
            {transactions.length} {transactions.length === 1 ? 'entry' : 'entries'}
            {sharePct !== null ? ` · ${sharePct}%` : ` · Avg ${formatCurrency(avgTx)}`}
          </span>
        </div>
      </div>

      {transactions.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-400 rounded-xl bg-[#F4F7FB] dark:bg-white/[0.03]">
          No entries for {filterName} in {scope === 'month' ? monthLabel : 'your ledger'}.
        </div>
      ) : (
        <div className="rounded-xl bg-[#F4F7FB] dark:bg-white/[0.04] divide-y divide-slate-200/50 dark:divide-white/5 max-h-60 overflow-y-auto">
          {transactions.map((tx, idx) => (
            <div
              key={tx.id || idx}
              className="px-3 py-2.5 flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">
                  {tx.description || tx.merchant || tx.category || 'Expense'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                  <span>{tx.date}</span>
                  <span>·</span>
                  <span>{tx.payment_mode || 'UPI'}</span>
                </div>
              </div>
              <span className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums shrink-0">
                {formatCurrency(parseFloat(tx.amount) || 0)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Reports({
  reportsData,
  selectedMonth,
  availableMonths = [],
  onSelectMonth,
  formatCurrency,
  activeTab: externalActiveTab,
  onTabChange: externalOnTabChange
}) {
  const { t } = useLanguage();
  const [internalActiveTab, setInternalActiveTab] = useState('overview');
  const rawTab = externalActiveTab !== undefined ? externalActiveTab : internalActiveTab;
  const isYearly = rawTab === 'yearly';
  const setActiveTab = externalOnTabChange || setInternalActiveTab;

  const [selectedYear, setSelectedYear] = useState(() =>
    selectedMonth ? selectedMonth.slice(0, 4) : new Date().getFullYear().toString()
  );
  const [yearlyData, setYearlyData] = useState(null);
  const [loadingYearly, setLoadingYearly] = useState(false);

  const [catSortBy, setCatSortBy] = useState('amount'); // 'amount' | 'count'
  const [catSearch, setCatSearch] = useState('');
  const [showAllCats, setShowAllCats] = useState(false);

  const [previewFilter, setPreviewFilter] = useState(null); // { section, type, name }
  const [previewScope, setPreviewScope] = useState('month'); // 'month' | 'all'

  useEffect(() => {
    if (selectedMonth) {
      setSelectedYear(selectedMonth.slice(0, 4));
    }
  }, [selectedMonth]);

  useEffect(() => {
    setPreviewFilter(null);
  }, [isYearly]);

  useEffect(() => {
    if (isYearly) {
      const loadYearly = async () => {
        try {
          setLoadingYearly(true);
          const data = await getYearlyReports(selectedYear);
          setYearlyData(data);
        } catch (e) {
          console.error('Error loading yearly reports:', e);
        } finally {
          setLoadingYearly(false);
        }
      };
      loadYearly();
    }
  }, [isYearly, selectedYear]);

  const sortedCategories = useMemo(() => {
    const query = catSearch.trim().toLowerCase();
    const list = [...(reportsData?.category_breakdown || [])].filter((c) => {
      if (!query) return true;
      return String(c.name || c.category || '').toLowerCase().includes(query);
    });
    if (catSortBy === 'count') {
      return list.sort((a, b) => (b.count || b.tx_count || 0) - (a.count || a.tx_count || 0));
    }
    return list.sort((a, b) => parseFloat(b.total || b.amount || 0) - parseFloat(a.total || a.amount || 0));
  }, [reportsData?.category_breakdown, catSortBy, catSearch]);

  const [cycleStartDay, setCycleStartDay] = useState(() => loadCycleStartDay());

  useEffect(() => {
    const onCycleChange = (e) => {
      const next = e?.detail?.cycleStartDay ?? loadCycleStartDay();
      setCycleStartDay(next);
    };
    window.addEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
    return () => window.removeEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
  }, []);

  const topMonthExpenses = useMemo(() => {
    const all = getLocalTransactions();
    if (!Array.isArray(all) || !selectedMonth) return [];
    return all
      .filter((tx) => {
        if (!tx || tx.is_deleted) return false;
        const type = String(tx.transaction_type || 'expense').toLowerCase();
        if (type !== 'expense') return false;
        return isDateInCycle(tx.date, selectedMonth, cycleStartDay, tx.month_key);
      })
      .sort((a, b) => (parseFloat(b.amount) || 0) - (parseFloat(a.amount) || 0))
      .slice(0, 3);
  }, [selectedMonth, reportsData, cycleStartDay]);

  const previewTransactions = useMemo(() => {
    if (!previewFilter) return [];
    const all = getLocalTransactions();
    if (!Array.isArray(all)) return [];
    const target = String(previewFilter.name || '').trim().toLowerCase();
    return all
      .filter((tx) => {
        if (!tx || tx.is_deleted) return false;
        const type = String(tx.transaction_type || 'expense').toLowerCase();
        if (type !== 'expense') return false;
        if (previewScope === 'month' && selectedMonth) {
          if (!isDateInCycle(tx.date, selectedMonth, cycleStartDay, tx.month_key)) return false;
        }
        if (previewFilter.type === 'payment') {
          return String(tx.payment_mode || 'UPI').trim().toLowerCase() === target;
        }
        return String(tx.category || 'Other').trim().toLowerCase() === target;
      })
      .sort(compareTransactionsNewestFirst);
  }, [previewFilter, previewScope, selectedMonth, cycleStartDay]);

  const previewTotal = useMemo(
    () => previewTransactions.reduce((sum, tx) => sum + (parseFloat(tx.amount) || 0), 0),
    [previewTransactions]
  );

  if (!reportsData) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-400 text-sm">
        Loading analytics...
      </div>
    );
  }

  const {
    total_spent = 0,
    total_income = 0,
    tx_count = 0,
    budget = 12000,
    remaining_budget = 0,
    category_breakdown = [],
    payment_breakdown = [],
    monthly_trend = []
  } = reportsData;

  const currentCalendarMonth = getCurrentCycleMonthKey(cycleStartDay);
  const currentIdx = availableMonths.indexOf(selectedMonth);
  const canGoNext = Boolean(currentIdx > 0 && availableMonths[currentIdx - 1] <= currentCalendarMonth);
  const canGoPrev = Boolean(currentIdx !== -1 && currentIdx < availableMonths.length - 1);

  const handlePrevMonth = () => {
    if (canGoPrev) onSelectMonth(availableMonths[currentIdx + 1]);
  };

  const handleNextMonth = () => {
    if (canGoNext) onSelectMonth(availableMonths[currentIdx - 1]);
  };

  const formatMonthName = (monthKey) => {
    if (!monthKey) return '';
    return getCycleDateRange(monthKey, cycleStartDay).shortLabel;
  };

  const activeCycleRange = getCycleDateRange(selectedMonth || currentCalendarMonth, cycleStartDay);
  const daysInMonth = activeCycleRange.totalDays || 30;
  const now = new Date();
  const startParts = activeCycleRange.start.split('-').map((v) => parseInt(v, 10));
  const cycleStartObj = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysElapsed = selectedMonth === currentCalendarMonth
    ? Math.max(1, Math.min(daysInMonth, Math.floor((todayMidnight - cycleStartObj) / 86400000) + 1))
    : daysInMonth;
  const dailyAverage = total_spent / daysElapsed;
  const budgetPct = budget > 0 ? Math.min(100, Math.round((total_spent / budget) * 100)) : 0;
  const savingsRate = total_income > 0 ? Math.round(((total_income - total_spent) / total_income) * 100) : null;

  const [selY, selM] = (selectedMonth || currentCalendarMonth).split('-').map(Number);
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const trendMap = {};
  (monthly_trend || []).forEach((m) => {
    if (m.month_key) trendMap[m.month_key] = parseFloat(m.total) || 0;
  });
  const sixMonthsPace = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(selY, selM - 1 - i, 1);
    const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    sixMonthsPace.push({
      month_key: mk,
      label: monthNames[d.getMonth()],
      total: trendMap[mk] !== undefined ? trendMap[mk] : 0,
      is_current: mk === selectedMonth
    });
  }
  const maxPace = Math.max(...sixMonthsPace.map((p) => p.total), 1);

  const toggleInlinePreview = (section, type, name, defaultScope = 'month') => {
    const isSame =
      previewFilter &&
      previewFilter.section === section &&
      previewFilter.type === type &&
      previewFilter.name === name;
    if (isSame) {
      setPreviewFilter(null);
    } else {
      setPreviewScope(defaultScope);
      setPreviewFilter({ section, type, name });
    }
  };

  const jumpToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const queryActive = catSearch.trim().length > 0;
  const visibleCategories = (queryActive || showAllCats)
    ? sortedCategories
    : sortedCategories.slice(0, 5);
  const hasMoreCategories = !queryActive && sortedCategories.length > 5;

  return (
    <div className="space-y-5 pb-8" data-testid="reports-page">
      {/* Desktop Header + 2-Mode Switcher */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0B1220] dark:text-white tracking-tight">
            {t('reports', 'Analytics')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isYearly
              ? `Annual breakdown for ${selectedYear}`
              : `${formatMonthName(selectedMonth)} · ${tx_count} ${tx_count === 1 ? 'entry' : 'entries'}`}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isYearly && (
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-[#111B2E] text-xs font-bold shadow-xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={!canGoPrev}
                aria-label="Previous month"
                className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="px-2 tabular-nums text-[#0B1220] dark:text-white">
                {formatMonthName(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                disabled={!canGoNext}
                aria-label="Next month"
                className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          )}

          <div className="inline-flex bg-slate-200/75 dark:bg-white/[0.06] p-1 rounded-2xl gap-1">
            {[
              { id: 'overview', label: t('monthly', 'Monthly') },
              { id: 'yearly', label: t('yearly', 'Annual') }
            ].map((tab) => {
              const active = tab.id === 'yearly' ? isYearly : !isYearly;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ========================================================
          MONTHLY VIEW (Unified Editorial Ledger Scroll)
         ======================================================== */}
      {!isYearly ? (
        <div className="space-y-6 animate-tab-content">
          {/* Compact Mobile Month Pill + Hero Spend */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Spent · {formatMonthName(selectedMonth)}
              </span>

              <div className="lg:hidden inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white dark:bg-[#111B2E] text-xs font-bold shadow-xs">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  disabled={!canGoPrev}
                  aria-label="Previous month"
                  className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-1.5 text-[11px] tabular-nums text-[#0B1220] dark:text-white">
                  {formatMonthName(selectedMonth)}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  disabled={!canGoNext}
                  aria-label="Next month"
                  className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <span className="text-3xl sm:text-4xl font-black text-[#0B1220] dark:text-white tracking-tight tabular-nums">
                {formatCurrency(total_spent)}
              </span>
              {budget > 0 && (
                <span className={`text-xs font-bold tabular-nums ${remaining_budget < 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                  {budgetPct}% of {formatCurrency(budget)}
                </span>
              )}
            </div>

            {budget > 0 && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    budgetPct >= 100 ? 'bg-rose-500' : budgetPct >= 80 ? 'bg-amber-500' : 'bg-[#1D72B8]'
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
              <div>
                <span className="text-slate-400 block">Income</span>
                <strong className="text-emerald-500 text-xs sm:text-sm tabular-nums">
                  {formatCurrency(total_income)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Daily Avg</span>
                <strong className="text-[#0B1220] dark:text-white text-xs sm:text-sm tabular-nums">
                  {formatCurrency(dailyAverage)}/d
                </strong>
              </div>
              <div className="text-right">
                <span className="text-slate-400 block">Saved</span>
                <strong className="text-[#1D72B8] dark:text-[#60A5FA] text-xs sm:text-sm tabular-nums">
                  {savingsRate !== null ? `${savingsRate}%` : '—'}
                </strong>
              </div>
            </div>

            {/* Quick Anchor Jump Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pt-1">
              <button
                type="button"
                onClick={() => jumpToSection('rep-sec-pace')}
                className="min-h-[34px] px-3 py-1 rounded-full bg-white dark:bg-[#111B2E] text-[11px] font-bold text-slate-600 dark:text-slate-300 shadow-xs shrink-0 cursor-pointer"
              >
                6-Month Pace
              </button>
              <button
                type="button"
                onClick={() => jumpToSection('rep-sec-categories')}
                className="min-h-[34px] px-3 py-1 rounded-full bg-white dark:bg-[#111B2E] text-[11px] font-bold text-slate-600 dark:text-slate-300 shadow-xs shrink-0 cursor-pointer"
              >
                Categories ({category_breakdown.length})
              </button>
              <button
                type="button"
                onClick={() => jumpToSection('rep-sec-channels')}
                className="min-h-[34px] px-3 py-1 rounded-full bg-white dark:bg-[#111B2E] text-[11px] font-bold text-slate-600 dark:text-slate-300 shadow-xs shrink-0 cursor-pointer"
              >
                Channels
              </button>
              {topMonthExpenses.length > 0 && (
                <button
                  type="button"
                  onClick={() => jumpToSection('rep-sec-largest')}
                  className="min-h-[34px] px-3 py-1 rounded-full bg-white dark:bg-[#111B2E] text-[11px] font-bold text-slate-600 dark:text-slate-300 shadow-xs shrink-0 cursor-pointer"
                >
                  Largest
                </button>
              )}
            </div>
          </div>

          {/* 6-Month Pace Capsule Bars */}
          <div id="rep-sec-pace" className="space-y-2 scroll-mt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                6-Month Pace
              </span>
              <span className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] tabular-nums">
                {formatMonthName(selectedMonth)}: {formatCurrency(total_spent)}
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2 items-end h-28 pt-2">
              {sixMonthsPace.map((m) => {
                const clickable = availableMonths.includes(m.month_key);
                const heightPx = m.total > 0 ? Math.max(10, Math.round((m.total / maxPace) * 56)) : 6;
                return (
                  <button
                    key={m.month_key}
                    type="button"
                    disabled={!clickable}
                    onClick={() => clickable && onSelectMonth(m.month_key)}
                    className={`flex flex-col items-center justify-end h-full gap-1 group ${clickable ? 'cursor-pointer' : 'cursor-default opacity-60'}`}
                  >
                    <span className={`text-[10px] tabular-nums truncate w-full text-center ${m.is_current ? 'font-extrabold text-[#1D72B8] dark:text-[#60A5FA]' : 'text-slate-400'}`}>
                      {m.total > 0 ? formatCurrency(m.total) : '—'}
                    </span>
                    <div
                      className={`w-full max-w-[24px] rounded-full transition-all duration-300 ${
                        m.is_current
                          ? 'bg-[#1D72B8]'
                          : 'bg-slate-200 dark:bg-white/10 group-hover:bg-sky-400/50'
                      }`}
                      style={{ height: `${heightPx}px` }}
                    />
                    <span className={`text-[11px] font-bold ${m.is_current ? 'text-[#1D72B8] dark:text-[#60A5FA]' : 'text-slate-400'}`}>
                      {m.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categories (Search + Sort + Single Grouped List + Show All Toggle + Inline Expand) */}
          <div id="rep-sec-categories" className="space-y-2.5 scroll-mt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Categories ({sortedCategories.length})
              </span>
              <button
                type="button"
                onClick={() => setCatSortBy((s) => (s === 'amount' ? 'count' : 'amount'))}
                className="min-h-[32px] px-1 text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] cursor-pointer"
              >
                Sort: {catSortBy === 'amount' ? 'Amount ↓' : 'Entries ↓'}
              </button>
            </div>

            {category_breakdown.length > 0 && (
              <div className="flex items-center gap-2 rounded-2xl bg-white dark:bg-[#111B2E] px-3 py-1 shadow-xs">
                <Search size={14} className="text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Filter categories..."
                  className="w-full min-h-[36px] bg-transparent text-xs text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            )}

            {visibleCategories.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111B2E] p-8 text-center text-xs text-slate-400 shadow-xs">
                {queryActive
                  ? `No categories matching "${catSearch}"`
                  : `No expenses recorded for ${formatMonthName(selectedMonth)}.`}
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
                {visibleCategories.map((cat, idx) => {
                  const catName = cat.name || cat.category || 'Other';
                  const catTotal = parseFloat(cat.total || cat.amount || 0);
                  const txs = cat.count || cat.tx_count || 0;
                  const pct = Math.min(100, parseFloat(cat.percentage) || 0);
                  const color = cat.color || PALETTE[idx % PALETTE.length];
                  const isExpanded =
                    previewFilter?.section === 'monthly' &&
                    previewFilter?.type === 'category' &&
                    previewFilter?.name === catName;

                  return (
                    <div key={catName + idx} className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleInlinePreview('monthly', 'category', catName, 'month')}
                        className="w-full min-h-[44px] text-left cursor-pointer space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: `${color}20` }}
                            >
                              <CategoryIcon name={catName} icon={cat.icon} color={color} size={15} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                                {catName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {txs} {txs === 1 ? 'entry' : 'entries'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <div className="text-sm font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                                {formatCurrency(catTotal)}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-400">
                                {cat.percentage}%
                              </div>
                            </div>
                            <ChevronDown
                              size={15}
                              className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-180 text-[#1D72B8]' : ''}`}
                            />
                          </div>
                        </div>
                        <div className="w-full h-1 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.max(4, pct)}%`, backgroundColor: color }}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <InlinePreviewPanel
                          filterName={catName}
                          scope={previewScope}
                          onScopeChange={setPreviewScope}
                          monthLabel={formatMonthName(selectedMonth)}
                          transactions={previewTransactions}
                          total={previewTotal}
                          monthTotalSpent={total_spent}
                          formatCurrency={formatCurrency}
                        />
                      )}
                    </div>
                  );
                })}

                {hasMoreCategories && (
                  <button
                    type="button"
                    onClick={() => setShowAllCats((prev) => !prev)}
                    className="w-full min-h-[44px] py-3 text-center text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:bg-slate-50 dark:hover:bg-white/[0.03] cursor-pointer"
                  >
                    {showAllCats
                      ? 'Show top 5 categories ↑'
                      : `Show all ${sortedCategories.length} categories ↓`}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Payment Channels (Single Grouped List + Inline Expand) */}
          <div id="rep-sec-channels" className="space-y-2.5 scroll-mt-4">
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Payment Channels
            </span>

            {payment_breakdown.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#111B2E] p-6 text-center text-xs text-slate-400 shadow-xs">
                No payment channel data for {formatMonthName(selectedMonth)}.
              </div>
            ) : (
              <>
                <div className="w-full h-2.5 rounded-full overflow-hidden flex gap-0.5 bg-slate-200 dark:bg-white/10">
                  {payment_breakdown.map((pm, idx) => (
                    <div
                      key={(pm.payment_mode || pm.mode) + idx}
                      className="h-full"
                      style={{
                        width: `${Math.max(4, parseFloat(pm.percentage) || 0)}%`,
                        backgroundColor: PALETTE[idx % PALETTE.length]
                      }}
                    />
                  ))}
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
                  {payment_breakdown.map((pm, idx) => {
                    const pmMode = pm.payment_mode || pm.mode || 'UPI';
                    const pmTotal = parseFloat(pm.total || pm.amount || 0);
                    const txs = pm.count || pm.tx_count || 0;
                    const avgTicket = txs > 0 ? pmTotal / txs : 0;
                    const color = PALETTE[idx % PALETTE.length];
                    const isExpanded =
                      previewFilter?.section === 'monthly' &&
                      previewFilter?.type === 'payment' &&
                      previewFilter?.name === pmMode;

                    return (
                      <div key={pmMode + idx} className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => toggleInlinePreview('monthly', 'payment', pmMode, 'month')}
                          className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">{pmMode}</div>
                              <div className="text-[11px] text-slate-400">
                                {txs} {txs === 1 ? 'txn' : 'txns'} · Avg {formatCurrency(avgTicket)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <div className="text-sm font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                                {formatCurrency(pmTotal)}
                              </div>
                              <div className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA]">
                                {pm.percentage}%
                              </div>
                            </div>
                            <ChevronDown
                              size={15}
                              className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-180 text-[#1D72B8]' : ''}`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <InlinePreviewPanel
                            filterName={pmMode}
                            scope={previewScope}
                            onScopeChange={setPreviewScope}
                            monthLabel={formatMonthName(selectedMonth)}
                            transactions={previewTransactions}
                            total={previewTotal}
                            monthTotalSpent={total_spent}
                            formatCurrency={formatCurrency}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Largest Expenses */}
          {topMonthExpenses.length > 0 && (
            <div id="rep-sec-largest" className="space-y-2 scroll-mt-4">
              <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                Largest Expenses
              </span>
              <div className="rounded-2xl bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
                {topMonthExpenses.map((tx, i) => (
                  <div key={tx.id || i} className="px-4 py-3 flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[#0B1220] dark:text-white truncate">
                        {tx.description || tx.merchant || tx.category || 'Expense'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {tx.category} · {tx.date}
                      </div>
                    </div>
                    <span className="text-xs sm:text-sm font-extrabold text-[#0B1220] dark:text-white tabular-nums shrink-0">
                      {formatCurrency(parseFloat(tx.amount) || 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ========================================================
           ANNUAL VIEW
           ======================================================== */
        <div className="space-y-5 animate-tab-content">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {selectedYear} Annual Summary
            </span>
            <div className="inline-flex p-0.5 rounded-full bg-white dark:bg-[#111B2E] text-xs font-bold shadow-xs">
              {(yearlyData?.available_years || [selectedYear]).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setSelectedYear(y)}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    selectedYear === y
                      ? 'bg-[#1D72B8] text-white'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#111B2E] p-4 shadow-xs space-y-3">
            <div className="text-3xl font-black text-[#0B1220] dark:text-white tabular-nums">
              {loadingYearly ? '...' : formatCurrency(yearlyData?.total_spent || 0)}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-white/10 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 block">Monthly Avg</span>
                <strong className="text-[#0B1220] dark:text-white tabular-nums">
                  {loadingYearly ? '...' : formatCurrency(yearlyData?.monthly_average || 0)}
                </strong>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 block">Peak Month</span>
                <strong className="text-[#1D72B8] dark:text-[#60A5FA]">
                  {yearlyData?.highest_month?.label || '—'}
                </strong>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Month-by-Month ({selectedYear})
            </span>
            <div className="rounded-2xl bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
              {(yearlyData?.months_data || []).map((m) => (
                <div key={m.label} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0B1220] dark:text-white">
                    {m.label} {selectedYear}
                  </span>
                  <span className="font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                    {m.total > 0 ? formatCurrency(m.total) : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
              Annual Categories ({selectedYear})
            </span>
            <div className="rounded-2xl bg-white dark:bg-[#111B2E] divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
              {(yearlyData?.category_breakdown || []).map((cat, idx) => {
                const isExpanded =
                  previewFilter?.section === 'yearly' &&
                  previewFilter?.type === 'category' &&
                  previewFilter?.name === cat.category;

                return (
                  <div key={cat.category + idx} className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleInlinePreview('yearly', 'category', cat.category, 'all')}
                      className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${cat.color || '#1D72B8'}18` }}
                        >
                          <CategoryIcon name={cat.category} icon={cat.icon} color={cat.color} size={15} />
                        </div>
                        <span className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                          {cat.category}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                            {formatCurrency(cat.total)}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-400">
                            {cat.percentage}%
                          </div>
                        </div>
                        <ChevronDown
                          size={15}
                          className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-180 text-[#1D72B8]' : ''}`}
                        />
                      </div>
                    </button>

                    {isExpanded && (
                      <InlinePreviewPanel
                        filterName={cat.category}
                        scope={previewScope}
                        onScopeChange={setPreviewScope}
                        monthLabel={formatMonthName(selectedMonth)}
                        transactions={previewTransactions}
                        total={previewTotal}
                        monthTotalSpent={total_spent}
                        formatCurrency={formatCurrency}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

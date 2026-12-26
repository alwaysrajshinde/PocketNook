import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  BarChart2,
  ArrowUpRight,
  TrendingUp,
  Wallet
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import CustomDropdown from '../components/CustomDropdown';
import { getYearlyReports } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { getLocalMonthKey } from '../utils/localDate';

export default function Reports({
  reportsData,
  selectedMonth,
  availableMonths = [],
  onSelectMonth,
  formatCurrency,
  activeTab: externalActiveTab,
  onTabChange: externalOnTabChange,
  onSelectCategory
}) {
  const { t } = useLanguage();
  const [internalActiveTab, setInternalActiveTab] = useState('overview'); // 'overview' | 'category' | 'payment' | 'yearly'
  const activeTab = externalActiveTab !== undefined ? externalActiveTab : internalActiveTab;
  const setActiveTab = externalOnTabChange || setInternalActiveTab;
  const [selectedYear, setSelectedYear] = useState(() => (selectedMonth ? selectedMonth.slice(0, 4) : new Date().getFullYear().toString()));
  const [yearlyData, setYearlyData] = useState(null);
  const [loadingYearly, setLoadingYearly] = useState(false);

  useEffect(() => {
    if (selectedMonth) {
      setSelectedYear(selectedMonth.slice(0, 4));
    }
  }, [selectedMonth]);

  useEffect(() => {
    if (activeTab === 'yearly') {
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
  }, [activeTab, selectedYear]);

  if (!reportsData) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-400 text-sm">
        Loading reports...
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
    chart_data = [],
    payment_breakdown = [],
    monthly_trend = []
  } = reportsData;

  const currentCalendarMonth = getLocalMonthKey();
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
    const [year, month] = monthKey.split('-');
    const date = new Date(parseInt(year, 10), parseInt(month, 10) - 1, 1);
    return date.toLocaleString('default', { month: 'short', year: 'numeric' });
  };

  const budgetPct = budget > 0 ? Math.min(100, Math.round((total_spent / budget) * 100)) : 0;

  // Donut chart math: guaranteed 360° circle
  const donutSize = 140;
  const strokeWidth = 20;
  const center = donutSize / 2;
  const radius = center - strokeWidth / 2;
  const circumference = 2 * Math.PI * radius;

  const cleanChartData = (() => {
    if (!chart_data || chart_data.length === 0) return [];
    const items = chart_data.map((item) => ({
      ...item,
      percentage: parseFloat(item.percentage) || 0,
      amount: parseFloat(item.amount) || 0,
      color: !item.color || item.color === '#94A3B8' ? '#3B82F6' : item.color
    }));

    const totalPct = items.reduce((sum, item) => sum + item.percentage, 0);
    if (totalPct > 0 && totalPct < 98) {
      const remainingPct = Math.round((100 - totalPct) * 10) / 10;
      const catsTotal = items.reduce((sum, item) => sum + item.amount, 0);
      const remainingAmt = Math.max(0, total_spent - catsTotal);
      return [
        ...items,
        {
          name: 'Others',
          percentage: remainingPct,
          amount: remainingAmt,
          color: '#3B82F6'
        }
      ];
    }
    return items;
  })();

  const totalRawPct = cleanChartData.reduce((sum, item) => sum + item.percentage, 0);
  const normalizedScale = totalRawPct > 0 ? 100 / totalRawPct : 1;

  let cumulativeAngle = 0;
  const donutSlices = cleanChartData.map((item) => {
    const normalizedPct = item.percentage * normalizedScale;
    const strokeDasharray = `${(normalizedPct / 100) * circumference} ${circumference}`;
    const strokeDashoffset = -((cumulativeAngle / 100) * circumference);
    cumulativeAngle += normalizedPct;
    return { ...item, strokeDasharray, strokeDashoffset };
  });

  return (
    <div className="space-y-4 pb-6" data-testid="reports-page">
      {/* Desktop Header & Segmented Tabs (Mobile uses Header.jsx) */}
      <div className="hidden lg:flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            Spending &amp; Expense Analytics
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {activeTab === 'yearly'
              ? `Annual overview and category distribution for ${selectedYear}`
              : `Financial summary and insights for ${formatMonthName(selectedMonth)}`}
          </p>
        </div>
      </div>

      <div className="hidden lg:grid w-full bg-slate-100 dark:bg-white/10 p-1 rounded-2xl grid-cols-4 gap-1">
        {[
          { id: 'overview', label: t('overview', 'Overview') },
          { id: 'category', label: `${t('categories', 'Categories')} (${category_breakdown.length})` },
          { id: 'payment', label: t('paymentModes', 'Payment Modes') },
          { id: 'yearly', label: t('yearly', 'Yearly') }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`py-2 rounded-xl text-xs font-semibold text-center truncate px-2 transition-all cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#1D72B8] text-white shadow-sm font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ========================================================
          YEARLY REPORT VIEW
         ======================================================== */}
      {activeTab === 'yearly' && (
        <div className="space-y-4 animate-tab-content">
          <div className="flex items-center justify-between gap-2.5 bg-white dark:bg-[#111B2E] p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Year
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(yearlyData?.available_years || [selectedYear]).map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setSelectedYear(y)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    selectedYear === y
                      ? 'bg-[#1D72B8] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/10 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400 block truncate">Spent ({selectedYear})</span>
              <div className="text-base sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1 truncate">
                {loadingYearly ? '...' : formatCurrency(yearlyData?.total_spent || 0)}
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">{yearlyData?.tx_count || 0} txns</span>
            </div>

            <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/10 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400 block truncate">Monthly Avg</span>
              <div className="text-base sm:text-2xl font-extrabold text-[#1D72B8] dark:text-[#60A5FA] tabular-nums mt-1 truncate">
                {loadingYearly ? '...' : formatCurrency(yearlyData?.monthly_average || 0)}
              </div>
              <span className="text-[10px] text-slate-400 block mt-0.5">Per month</span>
            </div>

            <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 dark:border-white/10 shadow-xs">
              <span className="text-[11px] font-semibold text-slate-400 block truncate">Peak Month</span>
              <div className="text-base sm:text-2xl font-extrabold text-rose-600 dark:text-rose-400 mt-1 truncate">
                {yearlyData?.highest_month?.label || '—'}
              </div>
              <span className="text-[10px] text-slate-400 tabular-nums block mt-0.5 truncate">
                {formatCurrency(yearlyData?.highest_month?.total || 0)}
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-4">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart2 size={16} className="text-[#1D72B8]" />
              <span>12-Month Spend ({selectedYear})</span>
            </h3>

            <div className="grid grid-cols-12 gap-1 sm:gap-2.5 items-end h-40 pt-4">
              {(yearlyData?.months_data || []).map((m) => (
                <div key={m.label} className="flex flex-col items-center gap-1.5 h-full justify-end group">
                  <div className="w-full max-w-[24px] h-28 flex items-end">
                    <div
                      title={`${m.label}: ${formatCurrency(m.total)}`}
                      className="w-full rounded-t-md bg-gradient-to-t from-[#0F172A] to-[#1D72B8] dark:from-[#1D4ED8] dark:to-[#60A5FA] transition-all duration-500"
                      style={{ height: `${Math.max(m.height_percent, 4)}%` }}
                    />
                  </div>
                  <span className="text-[9.5px] sm:text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {m.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Annual Categories ({selectedYear})
              </h3>
              {onSelectCategory && (
                <span className="text-[10.5px] font-medium text-slate-400">Tap to view</span>
              )}
            </div>

            <div className="space-y-2.5">
              {(yearlyData?.category_breakdown || []).map((cat, idx) => (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => onSelectCategory && onSelectCategory(cat.category)}
                  className="w-full text-left p-3 rounded-2xl bg-slate-50/80 dark:bg-white/[0.04] hover:border-[#1D72B8]/40 border border-slate-200/60 dark:border-white/5 space-y-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[11px] font-bold text-slate-400 w-4 shrink-0">#{idx + 1}</span>
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat.color || '#1D72B8'}18` }}
                      >
                        <CategoryIcon name={cat.category} icon={cat.icon} color={cat.color} size={15} />
                      </div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{cat.category}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums block">
                        {formatCurrency(cat.total)}
                      </span>
                      <span className="text-[10.5px] font-bold text-[#1D72B8] dark:text-[#60A5FA]">
                        {cat.percentage}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-200/80 dark:bg-white/10 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(cat.percentage, 100)}%`,
                        backgroundColor: cat.color || '#1D72B8'
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MONTHLY REPORT VIEW
         ======================================================== */}
      {activeTab !== 'yearly' && (
        <div className="space-y-4">
          {/* Compact Month Switcher Bar */}
          <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#111B2E] px-3 py-2.5 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrev}
              aria-label="Previous month"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="flex-1 max-w-[200px]">
              <CustomDropdown
                value={selectedMonth}
                onChange={(val) => onSelectMonth(val)}
                options={availableMonths.map((m) => ({ value: m, label: formatMonthName(m) }))}
                ariaLabel="Select report month"
                className="w-full"
                buttonClassName="rounded-xl py-1.5 text-xs font-bold justify-center"
              />
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={!canGoNext}
              aria-label="Next month"
              className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* SUB-TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-4 animate-tab-content">
              {/* Clean Monthly Summary Hero Card */}
              <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center">
                      <Wallet size={16} />
                    </div>
                    <div>
                      <div className="text-[11px] font-semibold text-slate-400">
                        {formatMonthName(selectedMonth)} Spending
                      </div>
                      <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(total_spent)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                      {tx_count} {tx_count === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                </div>

                {/* Budget Progress Bar */}
                {budget > 0 && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        Budget used: <strong className="text-slate-700 dark:text-slate-200">{budgetPct}%</strong>
                      </span>
                      <span className={`font-bold tabular-nums ${remaining_budget < 0 ? 'text-rose-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {remaining_budget < 0
                          ? `Over by ${formatCurrency(Math.abs(remaining_budget))}`
                          : `${formatCurrency(remaining_budget)} left`}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          budgetPct >= 100 ? 'bg-rose-500' : budgetPct >= 80 ? 'bg-amber-500' : 'bg-[#1D72B8]'
                        }`}
                        style={{ width: `${budgetPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {total_income > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Income Recorded</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{formatCurrency(total_income)}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Spending by Category (Donut + Tappable Legend) */}
                <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {t('spendingByCategory', 'Spending by Category')}
                    </h3>
                    {onSelectCategory && chart_data.length > 0 && (
                      <span className="text-[10.5px] font-medium text-slate-400">Tap to filter</span>
                    )}
                  </div>

                  {chart_data.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-8">
                      No spending recorded for this month.
                    </p>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                      <div className="relative flex-shrink-0 flex items-center justify-center">
                        <svg width={donutSize} height={donutSize} className="transform -rotate-90">
                          <circle
                            cx={center}
                            cy={center}
                            r={radius}
                            fill="transparent"
                            stroke="currentColor"
                            strokeWidth={strokeWidth}
                            className="text-slate-100 dark:text-white/10"
                          />
                          {donutSlices.map((slice, i) => (
                            <circle
                              key={slice.name || i}
                              cx={center}
                              cy={center}
                              r={radius}
                              fill="transparent"
                              stroke={slice.color || '#1D72B8'}
                              strokeWidth={strokeWidth}
                              strokeDasharray={slice.strokeDasharray}
                              strokeDashoffset={slice.strokeDashoffset}
                              className="transition-all duration-500"
                            />
                          ))}
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white tabular-nums leading-tight">
                            {formatCurrency(total_spent)}
                          </span>
                          <span className="text-[10px] text-slate-400 font-medium">Total</span>
                        </div>
                      </div>

                      <div className="flex-1 w-full space-y-1.5 max-h-52 overflow-y-auto pr-1">
                        {cleanChartData.map((item) => {
                          const canTap = Boolean(onSelectCategory && item.name !== 'Others');
                          return (
                            <button
                              key={item.name}
                              type="button"
                              disabled={!canTap}
                              onClick={() => canTap && onSelectCategory(item.name)}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-xl text-xs transition-colors ${
                                canTap ? 'hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer' : 'cursor-default'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: item.color || '#1D72B8' }}
                                />
                                <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">
                                  {item.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0 ml-2">
                                <span className="text-[11px] font-bold text-slate-900 dark:text-white tabular-nums">
                                  {item.percentage}%
                                </span>
                                {canTap && <ArrowUpRight size={12} className="text-slate-400" />}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* 6-Month Spending Trend */}
                <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <TrendingUp size={16} className="text-[#1D72B8]" />
                      <span>{t('monthlySpendingTrend', 'Monthly Trend')}</span>
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {t('last6Months', 'Last 6 Months')}
                    </span>
                  </div>

                  {(() => {
                    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                    const [selY, selM] = (selectedMonth || getLocalMonthKey()).split('-').map(Number);

                    const trendMap = {};
                    (monthly_trend || []).forEach((m) => {
                      if (m.month_key) trendMap[m.month_key] = parseFloat(m.total) || 0;
                    });

                    const sixMonthsTrend = [];
                    for (let i = 5; i >= 0; i--) {
                      const d = new Date(selY, selM - 1 - i, 1);
                      const yStr = String(d.getFullYear());
                      const mNum = String(d.getMonth() + 1).padStart(2, '0');
                      const mk = `${yStr}-${mNum}`;
                      const shortLabel = monthNames[d.getMonth()];
                      const total = trendMap[mk] !== undefined ? trendMap[mk] : 0;
                      sixMonthsTrend.push({
                        month_key: mk,
                        label: shortLabel,
                        total,
                        is_current: mk === selectedMonth
                      });
                    }

                    const maxTrendSpend = Math.max(...sixMonthsTrend.map((m) => m.total || 0), 1000);
                    const w = 320;
                    const h = 104;
                    const padX = 14;
                    const padY = 12;
                    const pts = sixMonthsTrend.map((m, idx) => {
                      const x = padX + (idx * (w - padX * 2)) / Math.max(1, sixMonthsTrend.length - 1);
                      const y = h - padY - ((m.total / maxTrendSpend) * (h - padY * 2));
                      return { x, y, ...m };
                    });
                    const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
                    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h} L ${pts[0].x.toFixed(1)} ${h} Z`;

                    return (
                      <div className="space-y-3">
                        <div className="w-full overflow-hidden">
                          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32 overflow-visible">
                            <defs>
                              <linearGradient id="pnTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#1D72B8" stopOpacity="0.28" />
                                <stop offset="100%" stopColor="#1D72B8" stopOpacity="0.02" />
                              </linearGradient>
                            </defs>
                            {[0.25, 0.5, 0.75].map((ratio, i) => (
                              <line
                                key={i}
                                x1={padX}
                                x2={w - padX}
                                y1={padY + ratio * (h - padY * 2)}
                                y2={padY + ratio * (h - padY * 2)}
                                stroke="currentColor"
                                strokeDasharray="3 3"
                                className="text-slate-200 dark:text-white/10"
                              />
                            ))}
                            <path d={areaPath} fill="url(#pnTrendAreaGrad)" />
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#1D72B8"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            {pts.map((p) => (
                              <circle
                                key={p.month_key}
                                cx={p.x}
                                cy={p.y}
                                r={p.is_current ? 5 : 3.5}
                                fill={p.is_current ? '#1D72B8' : '#FFFFFF'}
                                stroke="#1D72B8"
                                strokeWidth="2"
                              />
                            ))}
                          </svg>
                        </div>

                        <div className="grid grid-cols-6 gap-1">
                          {pts.map((m) => {
                            const clickable = availableMonths.includes(m.month_key);
                            return (
                              <button
                                key={m.month_key}
                                type="button"
                                disabled={!clickable}
                                onClick={() => clickable && onSelectMonth(m.month_key)}
                                className={`py-1.5 px-1 rounded-xl text-center transition-all ${
                                  m.is_current
                                    ? 'bg-[#1D72B8] text-white shadow-xs'
                                    : clickable
                                    ? 'bg-slate-50 dark:bg-white/5 hover:bg-blue-50 text-slate-600 dark:text-slate-300 cursor-pointer'
                                    : 'text-slate-400 dark:text-slate-600 cursor-default'
                                }`}
                              >
                                <span className="text-[10px] font-bold block">{m.label}</span>
                                <span className={`text-[9.5px] tabular-nums block truncate ${m.is_current ? 'text-blue-100' : 'text-slate-400'}`}>
                                  {m.total > 0 ? formatCurrency(m.total) : '—'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: CATEGORY BREAKDOWN (Tappable to filter Transactions) */}
          {activeTab === 'category' && (
            <div className="space-y-4 animate-tab-content">
              <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <BarChart2 size={16} className="text-[#1D72B8]" />
                      <span>All Categories ({category_breakdown.length})</span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      {onSelectCategory ? 'Tap any category to view its transactions' : 'Ranked by total spending'}
                    </p>
                  </div>
                  {category_breakdown.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-[#1D72B8] dark:text-[#60A5FA] text-[11px] font-bold shrink-0">
                      Top: {category_breakdown[0]?.name || category_breakdown[0]?.category}
                    </span>
                  )}
                </div>

                {category_breakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-8">No category spending this month.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {category_breakdown.map((cat, idx) => {
                      const catName = cat.name || cat.category || 'Other';
                      const catTotal = parseFloat(cat.total || cat.amount || 0);
                      const txs = cat.count || cat.tx_count || 0;
                      return (
                        <button
                          key={catName + idx}
                          type="button"
                          onClick={() => onSelectCategory && onSelectCategory(catName)}
                          className="w-full text-left p-3 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] hover:border-[#1D72B8]/50 space-y-2 transition-all cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-[11px] font-bold text-slate-400 w-4 shrink-0">#{idx + 1}</span>
                              <div
                                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${cat.color || '#1D72B8'}18` }}
                              >
                                <CategoryIcon name={catName} icon={cat.icon} color={cat.color} size={16} />
                              </div>
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block truncate">
                                  {catName}
                                </span>
                                <span className="text-[10px] text-slate-400 block">
                                  {txs} {txs === 1 ? 'transaction' : 'transactions'}
                                </span>
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums block">
                                {formatCurrency(catTotal)}
                              </span>
                              <span className="text-[10.5px] font-bold text-[#1D72B8] dark:text-[#60A5FA]">
                                {cat.percentage}%
                              </span>
                            </div>
                          </div>
                          <div className="w-full bg-slate-200/80 dark:bg-white/10 h-1.5 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(cat.percentage, 100)}%`,
                                backgroundColor: cat.color || '#1D72B8'
                              }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SUB-TAB 3: PAYMENT BREAKDOWN */}
          {activeTab === 'payment' && (
            <div className="space-y-4 animate-tab-content">
              <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-4 sm:p-5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-3">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <CreditCard size={16} className="text-[#1D72B8]" />
                  <span>Payment Channels Split</span>
                </h3>

                <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-slate-100 dark:bg-white/5">
                  {payment_breakdown.map((pm, idx) => {
                    const colors = ['#1D72B8', '#10B981', '#3B82F6', '#F59E0B', '#EC4899'];
                    const pct = Math.max(2, parseFloat(pm.percentage) || 0);
                    return (
                      <div
                        key={pm.payment_mode || pm.mode || idx}
                        className="h-full transition-all duration-500"
                        style={{ width: `${pct}%`, backgroundColor: colors[idx % colors.length] }}
                      />
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {payment_breakdown.map((pm, idx) => {
                    const colors = ['#1D72B8', '#10B981', '#3B82F6', '#F59E0B', '#EC4899'];
                    const pmMode = pm.payment_mode || pm.mode || 'UPI';
                    const pmTotal = parseFloat(pm.total || pm.amount || 0);
                    const txs = pm.count || pm.tx_count || 0;
                    return (
                      <div
                        key={pmMode + idx}
                        className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: colors[idx % colors.length] }} />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{pmMode}</span>
                          </div>
                          <span className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full">
                            {pm.percentage}%
                          </span>
                        </div>
                        <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(pmTotal)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {txs} {txs === 1 ? 'transaction' : 'transactions'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

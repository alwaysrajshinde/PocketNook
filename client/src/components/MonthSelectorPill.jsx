import React, { useState, useEffect } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { getCycleDateRange, loadCycleStartDay, BUDGET_CYCLE_EVENT } from '../utils/budgetCycle';

/**
 * Simple, clean Month Selector Pill matching PocketNook's frosted-glass top bar.
 */
export default function MonthSelectorPill({
  selectedMonth,
  availableMonths = [],
  onSelectMonth,
  variant = 'mobile',
  dropdownAlign = 'center'
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [cycleStartDay, setCycleStartDay] = useState(() => loadCycleStartDay());

  useEffect(() => {
    const onCycle = () => setCycleStartDay(loadCycleStartDay());
    window.addEventListener(BUDGET_CYCLE_EVENT, onCycle);
    return () => window.removeEventListener(BUDGET_CYCLE_EVENT, onCycle);
  }, []);

  const formatMonthName = (monthKey) => {
    if (!monthKey || monthKey === 'all') return 'All Time';
    return getCycleDateRange(monthKey, cycleStartDay).shortLabel;
  };

  const isMobile = variant === 'mobile';
  const pillClasses = isMobile
    ? 'h-10 px-4 bg-white/90 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 backdrop-blur-md border border-white/70 dark:border-white/10 shadow-xs'
    : 'h-9 px-3.5 bg-white/90 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs hover:border-[#1D72B8]/40';

  const alignClass = dropdownAlign === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2';

  return (
    <div className="relative inline-flex items-center justify-center" data-testid="month-selector-pill">
      <button
        type="button"
        onClick={() => setDropdownOpen((o) => !o)}
        aria-label="Select Month"
        className={`inline-flex items-center gap-2 rounded-full text-[#0B1220] dark:text-white text-[13px] font-semibold tracking-tight transition-colors cursor-pointer ${pillClasses}`}
      >
        <Calendar size={14} strokeWidth={2} className="text-[#1D72B8] dark:text-[#60A5FA] flex-shrink-0" />
        <span className="whitespace-nowrap">{formatMonthName(selectedMonth)}</span>
        <ChevronDown
          size={13}
          strokeWidth={2}
          className={`text-slate-400 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {dropdownOpen && availableMonths && availableMonths.length > 0 && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setDropdownOpen(false)} />
          <div
            className={`absolute top-full ${alignClass} mt-2 w-44 bg-white dark:bg-[#111B2E] rounded-2xl shadow-xl border border-slate-200/90 dark:border-white/10 p-1.5 z-40 max-h-60 overflow-y-auto animate-dropdown`}
          >
            {availableMonths.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  if (onSelectMonth) onSelectMonth(m);
                  setDropdownOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  selectedMonth === m
                    ? 'bg-[#1D72B8] text-white font-bold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
                }`}
              >
                {formatMonthName(m)}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

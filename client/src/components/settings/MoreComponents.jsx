import React from 'react';
import { ChevronRight } from 'lucide-react';

/**
 * Labeled section wrapper for PocketNook Control Centre (More page).
 */
export function MenuSection({ title, children }) {
  return (
    <section className="space-y-1.5">
      {title && (
        <h2 className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </h2>
      )}
      <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
        {children}
      </div>
    </section>
  );
}

/**
 * Standardized single/two-line navigation row inside a MenuSection.
 */
export function MenuItem({
  icon: Icon,
  iconClassName = 'text-slate-500 dark:text-slate-400',
  label,
  subtitle = null,
  value = null,
  valueClassName = 'text-xs text-slate-400',
  onClick,
  danger = false,
  hideChevron = false,
  disabled = false,
  testId = undefined
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-all duration-100 active:scale-[0.985] cursor-pointer touch-manipulation disabled:opacity-60 ${
        danger
          ? 'hover:bg-rose-50/70 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400'
          : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <Icon
            size={17}
            className={`flex-shrink-0 ${danger ? 'text-rose-600 dark:text-rose-400' : iconClassName}`}
          />
        )}
        <div className="min-w-0">
          <div className={`text-sm font-medium truncate ${danger ? 'font-semibold' : 'text-slate-900 dark:text-white'}`}>
            {label}
          </div>
          {subtitle && (
            <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
              {subtitle}
            </div>
          )}
        </div>
      </div>

      {(!hideChevron || value !== null) && (
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {value !== null && (
            <span className={valueClassName}>{value}</span>
          )}
          {!hideChevron && (
            <ChevronRight size={16} className="text-slate-300 dark:text-slate-600" />
          )}
        </div>
      )}
    </button>
  );
}

/**
 * Compact 2x2 Quick Action tile for high-frequency Control Centre tools.
 */
export function QuickActionTile({
  icon: Icon,
  iconBgClass = 'bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#60A5FA]',
  label,
  value,
  onClick,
  testId = undefined
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs text-left hover:border-[#1D72B8]/40 active:scale-[0.97] transition-all duration-100 cursor-pointer touch-manipulation flex items-center gap-2.5 sm:gap-3 min-w-0"
    >
      <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}>
        <Icon size={16} />
      </div>
      <div className="min-w-0">
        <div className="text-[11.5px] sm:text-xs font-bold text-[#0B1220] dark:text-white truncate">{label}</div>
        <div className="text-[10.5px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums truncate">
          {value}
        </div>
      </div>
    </button>
  );
}

import React from 'react';
import { Bell, Sun, Moon, Plus, Settings as SettingsIcon, Wallet, Sparkles, LayoutGrid, BarChart3 } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { IS_QA, APP_DISPLAY_NAME } from '../utils/appBrand';
import MonthSelectorPill from './MonthSelectorPill';

export default function WindowsHeader({
  userName = 'User',
  selectedMonth = '2026-11',
  availableMonths = [],
  onSelectMonth,
  onOpenAddExpense,
  onOpenWhatsAppAssistant,
  onOpenNotifications,
  onOpenSettings,
  hasUnreadNotifications = false,
  activeTab = 'overview',
  onTabChange
}) {
  const { toggleTheme, isDark } = useTheme();
  const { t } = useLanguage();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return t('goodMorning', 'Good Morning');
    if (hour < 17) return t('goodAfternoon', 'Good Afternoon');
    return t('goodEvening', 'Good Evening');
  };

  const initials = (userName || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'U';

  return (
    <header className="sticky top-0 z-30 w-full backdrop-blur-xl bg-white/80 dark:bg-[#0B1220]/85 border-b border-slate-200/75 dark:border-white/[0.08] transition-colors">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand + Context Greeting */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-shrink-0">
            <div
              className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#0B1220] to-[#1D72B8] text-white flex items-center justify-center shadow-sm shadow-blue-900/20"
              title={APP_DISPLAY_NAME}
            >
              <Wallet size={17} strokeWidth={2.2} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-extrabold text-[#0B1220] dark:text-white tracking-tight">
                {APP_DISPLAY_NAME}
              </span>
              {IS_QA && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#1D72B8]/12 text-[#1D72B8] dark:text-[#93C5FD] border border-[#1D72B8]/25 text-[10px] font-extrabold leading-none">
                  QA
                </span>
              )}
            </div>
          </div>

          <span className="h-4 w-px bg-slate-200 dark:bg-white/10 hidden xl:block" />

          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate hidden xl:block">
            {getGreeting()}, <strong className="font-semibold text-slate-700 dark:text-slate-200">{(userName || 'User').split(' ')[0]}</strong>
          </span>
        </div>

        {/* Center: Clean Pill Navigation */}
        {onTabChange && (
          <nav
            aria-label="Desktop Navigation"
            className="hidden md:flex items-center p-1 rounded-full bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10"
          >
            {[
              { id: 'overview', label: 'Overview', icon: LayoutGrid },
              { id: 'analytics', label: 'Analytics', icon: BarChart3 }
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#0B1220] dark:hover:text-white'
                  }`}
                >
                  <Icon size={13} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {/* Right Controls: Month Pill | Ask AI | Add Expense | Utility Icons | Account/Settings */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {availableMonths && availableMonths.length > 0 && onSelectMonth && (
            <MonthSelectorPill
              selectedMonth={selectedMonth}
              availableMonths={availableMonths}
              onSelectMonth={onSelectMonth}
              variant="desktop"
              dropdownAlign="right"
            />
          )}

          {onOpenWhatsAppAssistant && (
            <button
              type="button"
              onClick={onOpenWhatsAppAssistant}
              data-testid="ai-assistant-btn"
              aria-label="Open PocketNook AI Assistant"
              className="relative h-9 px-3.5 rounded-full bg-gradient-to-tr from-[#1D72B8] via-[#38BDF8] to-[#6366F1] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm shadow-sky-500/30 hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              <Sparkles size={13} />
              <span>Ask AI</span>
            </button>
          )}

          {onOpenAddExpense && (
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="h-9 px-4 rounded-full bg-[#0B1220] hover:bg-slate-800 dark:bg-[#1D72B8] dark:hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs active:scale-[0.98] transition-all cursor-pointer"
            >
              <Plus size={14} strokeWidth={2.5} />
              <span>{t('addExpense', 'Add Expense')}</span>
            </button>
          )}

          <span className="h-4 w-px bg-slate-200 dark:bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
            aria-label="Toggle Theme"
            className="w-9 h-9 rounded-full bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-amber-300 transition-colors cursor-pointer"
          >
            {isDark ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative w-9 h-9 rounded-full bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-center text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <Bell size={15} />
            {hasUnreadNotifications && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#1D72B8] ring-2 ring-white dark:ring-[#0B1220]" />
            )}
          </button>

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              title="Settings & Account"
              aria-label="Settings & Account"
              data-testid="desktop-settings-btn"
              className="h-9 pl-1.5 pr-3 rounded-full bg-slate-100/80 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/[0.08] flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <span className="w-6 h-6 rounded-full bg-[#0B1220] dark:bg-[#1D72B8] text-white text-[10px] font-bold flex items-center justify-center">
                {initials}
              </span>
              <SettingsIcon size={13} className="text-slate-500 dark:text-slate-400" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

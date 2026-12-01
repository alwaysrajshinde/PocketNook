import React, { useState, useEffect } from 'react';
import {
  Bell, CheckCircle2, Sun, Moon, LogOut, User,
  Search, X, Settings as SettingsIcon, ArrowLeft
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { IS_QA } from '../utils/appBrand';

export default function Header({
  userName = "User",
  userEmail = "",
  selectedMonth = "2026-11",
  availableMonths = [],
  onSelectMonth,
  onOpenNotifications,
  onOpenProfile,
  onOpenAppSettings,
  onBackHome,
  settingsSection = 'account',
  onLogout,
  hasUnreadNotifications = false,
  activeTab = 'home',
  authProvider = 'password',
  emailVerified = false,
  onResendVerification,
  onOpenImport,
  onExportExcel,
  onExportJson,
  reportsActiveTab = 'overview',
  onSelectReportsTab,
  settingsSearch = '',
  onSettingsSearchChange
}) {
  const { toggleTheme, isDark } = useTheme();
  const { t, language } = useLanguage();
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setProfileOpen(false);
      }
    }
    if (profileOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profileOpen]);

  const getTodayLockup = () => {
    const today = new Date();
    const locale = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : language === 'es' ? 'es-ES' : 'en-US';
    return {
      weekday: today.toLocaleDateString(locale, { weekday: 'long' }),
      dayMonth: today.toLocaleDateString(locale, { month: 'long', day: 'numeric' })
    };
  };
  const todayLockup = getTodayLockup();

  return (
    <header className="px-4 pt-3.5 pb-2 relative transition-colors bg-transparent">
      {/* HOME HEADER: Pure Reference Image Screen 1 Top Bar (Left Gear | Center Date Pill | Right Bell) */}
      {activeTab === 'home' ? (
        <div className="flex items-center justify-between gap-2">
          {/* Left: Circular White Settings / Profile Button */}
          <div className="relative flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                if (onOpenAppSettings) {
                  onOpenAppSettings();
                } else {
                  setProfileOpen(!profileOpen);
                }
              }}
              aria-label="Settings"
              className="w-10 h-10 rounded-full bg-white/90 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 backdrop-blur-md border border-white/70 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-white shadow-xs transition-colors cursor-pointer"
            >
              <SettingsIcon size={17} strokeWidth={1.8} />
            </button>

            {profileOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                <div className="absolute left-0 mt-2 w-60 bg-white dark:bg-[#111B2E] rounded-2xl shadow-xl border border-slate-200/90 dark:border-white/10 p-2 z-40 space-y-1 animate-slide-up">
                  <div className="px-3 py-2.5 border-b border-slate-100 dark:border-white/10">
                    <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                      {userName}
                    </span>
                    <span className="text-[11px] text-slate-400 block truncate">
                      {userEmail}
                    </span>
                    {authProvider === 'google.com' ? (
                      <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        <CheckCircle2 size={11} />
                        <span>Google Account</span>
                      </span>
                    ) : emailVerified ? (
                      <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        <CheckCircle2 size={11} />
                        <span>Email Verified</span>
                      </span>
                    ) : (
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10px] font-semibold">
                          <span>Pending Verification</span>
                        </span>
                        {onResendVerification && (
                          <button
                            type="button"
                            onClick={onResendVerification}
                            className="text-[10px] text-[#1D72B8] dark:text-blue-400 font-bold hover:underline cursor-pointer"
                          >
                            Resend
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleTheme()}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      {isDark ? <Sun size={14} className="text-amber-400" /> : <Moon size={14} className="text-slate-500" />}
                      <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      if (onOpenProfile) onOpenProfile();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
                  >
                    <User size={14} className="text-slate-400" />
                    <span>{t('accountSettings', 'Account Settings')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      if (onLogout) onLogout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors text-left cursor-pointer"
                  >
                    <LogOut size={14} />
                    <span>{t('logOut', 'Log Out')}</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Center: Two-Line Editorial Date Lockup (No Background) */}
          <div
            data-testid="mobile-today-date"
            className="flex flex-col items-center justify-center text-center leading-none select-none"
          >
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1D72B8] dark:text-[#60A5FA]">
              {todayLockup.weekday}
            </span>
            <span className="text-[17px] font-extrabold text-[#0B1220] dark:text-white tracking-tight mt-0.5 whitespace-nowrap">
              {todayLockup.dayMonth}
            </span>
          </div>

          {/* Right: Circular White Notification Bell */}
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative w-10 h-10 rounded-full bg-white/90 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 backdrop-blur-md border border-white/70 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-white shadow-xs transition-colors cursor-pointer flex-shrink-0"
          >
            <Bell size={17} strokeWidth={1.8} />
            {hasUnreadNotifications && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#1D72B8] ring-2 ring-white dark:ring-[#111B2E]" />
            )}
          </button>
        </div>
      ) : (
        /* NON-HOME TABS HEADER (Transactions, Analytics, More — Finora Native Header) */
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {activeTab === 'transactions' ? (
                <h1 className="text-xl font-extrabold text-[#0B1220] dark:text-white tracking-tight truncate">
                  {t('transactions', 'Transactions')}
                </h1>
              ) : activeTab === 'reports' ? (
                <h1 className="text-xl font-extrabold text-[#0B1220] dark:text-white tracking-tight truncate">
                  {t('reports', 'Insights')}
                </h1>
              ) : settingsSection === 'app-settings' ? (
                <div className="flex items-center gap-2">
                  {onBackHome && (
                    <button
                      type="button"
                      onClick={onBackHome}
                      aria-label="Back to Overview"
                      className="w-8 h-8 rounded-full bg-white/80 dark:bg-[#111B2E] border border-white/60 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-white shadow-xs cursor-pointer"
                    >
                      <ArrowLeft size={15} strokeWidth={2.2} />
                    </button>
                  )}
                  <h1 className="text-xl font-extrabold text-[#0B1220] dark:text-white tracking-tight truncate">
                    {t('settings', 'Settings')}
                  </h1>
                </div>
              ) : (
                <h1 className="text-xl font-extrabold text-[#0B1220] dark:text-white tracking-tight truncate">
                  {t('account', 'Account')}
                </h1>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {IS_QA && (
                <span
                  data-testid="qa-env-badge"
                  className="px-2 py-0.5 rounded-full bg-[#0B1220]/10 dark:bg-amber-500/20 text-[#0B1220] dark:text-amber-300 text-[9px] font-bold tracking-wider uppercase"
                >
                  QA
                </span>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle Theme"
                title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}
                className="w-9 h-9 rounded-full bg-white/80 dark:bg-[#111B2E] border border-white/60 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-amber-300 hover:bg-white transition-colors shadow-xs cursor-pointer"
              >
                {isDark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-full bg-white/80 dark:bg-[#111B2E] border border-white/60 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-slate-200 hover:bg-white transition-colors shadow-xs cursor-pointer"
              >
                <Bell size={15} />
                {hasUnreadNotifications && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#1D72B8] ring-2 ring-white dark:ring-[#111B2E]" />
                )}
              </button>
            </div>
          </div>

          {activeTab === 'reports' && (
            <div className="mt-3 w-full bg-white/90 dark:bg-[#111B2E] p-1 rounded-full border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-1 shadow-xs">
              {[
                { id: 'overview', label: t('overview', 'Overview') },
                { id: 'category', label: t('categories', 'Categories') },
                { id: 'payment', label: t('paymentModes', 'Payment') },
                { id: 'yearly', label: t('yearly', 'Yearly') }
              ].map((tab) => {
                const isActive = (reportsActiveTab || 'overview') === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectReportsTab && onSelectReportsTab(tab.id)}
                    className={`flex-1 py-1.5 px-1 rounded-full text-[11px] sm:text-xs tracking-tight transition-colors cursor-pointer whitespace-nowrap text-center ${
                      isActive
                        ? 'bg-[#1D72B8] text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'settings' && settingsSection === 'app-settings' && (
            <div className="mt-3 flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/80 dark:bg-[#111B2E]/90 backdrop-blur-md border border-white/90 dark:border-white/10 shadow-[0_4px_16px_rgba(15,23,42,0.05)] focus-within:bg-white dark:focus-within:bg-[#111B2E] focus-within:border-[#1D72B8]/40 focus-within:ring-4 focus-within:ring-[#1D72B8]/10 transition-all">
              <span className="w-7 h-7 rounded-xl bg-[#1D72B8]/10 dark:bg-[#60A5FA]/15 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <Search size={14} strokeWidth={2.4} />
              </span>
              <input
                type="text"
                value={settingsSearch || ''}
                onChange={(e) => onSettingsSearchChange && onSettingsSearchChange(e.target.value)}
                placeholder={t('searchSettingsPlaceholder', 'Search settings, budget, export...')}
                className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
              />
              {settingsSearch && (
                <button
                  type="button"
                  onClick={() => onSettingsSearchChange && onSettingsSearchChange('')}
                  aria-label="Clear Search"
                  className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X size={12} strokeWidth={2.5} />
                </button>
              )}
            </div>
          )}
        </>
      )}
    </header>
  );
}

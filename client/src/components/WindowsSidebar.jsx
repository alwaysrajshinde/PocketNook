import React from 'react';
import {
  Home, ReceiptText, Plus, BarChart2,
  Settings, LogOut, User
} from 'lucide-react';
import PocketNookLogo from './PocketNookLogo';
import { APP_VERSION, APP_SHORT_DATE } from '../constants/version';
import { useLanguage } from '../context/LanguageContext';
import { IS_QA, APP_DISPLAY_NAME } from '../utils/appBrand';

export default function WindowsSidebar({
  activeTab,
  onTabChange,
  onOpenAddExpense,
  userName = 'User',
  userEmail = '',
  onLogout,
  onOpenReleaseNotes
}) {
  const { t } = useLanguage();

  const menuItems = [
    { id: 'home', label: t('home', 'Home'), icon: Home },
    { id: 'transactions', label: t('transactions', 'Transactions'), icon: ReceiptText },
    { id: 'reports', label: t('reports', 'Insights'), icon: BarChart2 },
    { id: 'account', label: t('account', 'Account'), icon: User },
    { id: 'app-settings', label: t('settings', 'Settings'), icon: Settings }
  ];

  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'U';

  return (
    <aside className="w-[244px] h-screen bg-white/95 dark:bg-[#0B1220] border-r border-slate-200/70 dark:border-white/10 flex flex-col justify-between select-none sticky top-0 transition-colors">
      {/* Top Brand, Primary Action & Minimal Navigation */}
      <div className="p-4 space-y-5">
        {/* Brand Header */}
        <div className="px-2 pt-1 flex items-center gap-3">
          <div className={`relative w-9 h-9 rounded-2xl text-white flex items-center justify-center shadow-sm ${IS_QA ? 'bg-amber-600' : 'bg-gradient-to-br from-[#0B1220] via-[#1D72B8] to-[#38BDF8]'}`}>
            <PocketNookLogo size={20} className="drop-shadow-[0_0_6px_rgba(96,165,250,0.75)]" />
            {IS_QA && (
              <span className="absolute -bottom-1 -right-1 px-1 bg-slate-900 text-amber-300 border border-amber-300 text-[8px] font-black rounded leading-tight">
                QA
              </span>
            )}
          </div>
          <div className="min-w-0">
            <span className="text-sm font-extrabold text-[#0B1220] dark:text-white tracking-tight block truncate">
              {APP_DISPLAY_NAME}
            </span>
            <span className="text-[10px] font-medium text-slate-400 block truncate">
              {IS_QA ? 'QA Staging' : 'Personal Vault'}
            </span>
          </div>
        </div>

        {/* Primary Add Expense CTA */}
        <button
          type="button"
          onClick={onOpenAddExpense}
          className="w-full py-2.5 px-4 rounded-2xl bg-[#1D72B8] hover:bg-[#19629E] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm shadow-blue-900/15 active:scale-[0.98] transition-all cursor-pointer"
        >
          <Plus size={15} strokeWidth={2.5} />
          <span>{t('addExpense', 'Add Expense')}</span>
        </button>

        {/* Minimal 5-Item Navigation */}
        <nav aria-label="Desktop Navigation" className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0B1220] text-white dark:bg-white dark:text-[#0B1220] shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-white/5 hover:text-[#0B1220] dark:hover:text-white'
                }`}
              >
                <Icon size={17} strokeWidth={isActive ? 2.3 : 1.9} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Clean Bottom User Card & Version */}
      <div className="p-3.5 space-y-2 border-t border-slate-100 dark:border-white/5">
        <div
          data-testid="sidebar-profile-card"
          onClick={() => onTabChange('account')}
          role="button"
          tabIndex={0}
          className="p-2.5 rounded-2xl bg-slate-50/80 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 hover:border-[#1D72B8]/40 transition-colors cursor-pointer flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8] text-white font-bold text-xs flex items-center justify-center flex-shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#0B1220] dark:text-white block truncate">
                {userName}
              </span>
              <span className="text-[10px] text-slate-400 block truncate">
                {userEmail}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onLogout) onLogout();
            }}
            title="Log Out"
            aria-label="Log Out"
            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer flex-shrink-0"
          >
            <LogOut size={14} />
          </button>
        </div>

        <div className="px-1 flex items-center justify-between text-[10px] text-slate-400 font-mono">
          <button
            type="button"
            onClick={onOpenReleaseNotes}
            className="hover:text-[#1D72B8] dark:hover:text-[#60A5FA] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>{APP_VERSION} · {APP_SHORT_DATE}</span>
          </button>
          <span className="text-[9px] uppercase tracking-wider">PWA</span>
        </div>
      </div>
    </aside>
  );
}

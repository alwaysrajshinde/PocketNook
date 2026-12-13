import React from 'react';
import { createPortal } from 'react-dom';
import { Home, ReceiptText, Plus, BarChart2, LayoutGrid } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function Navbar({
  activeTab,
  onTabChange,
  onOpenAddExpense
}) {
  const { t } = useLanguage();

  const items = [
    { id: 'home', label: t('home', 'Home'), icon: Home },
    { id: 'transactions', label: t('transactions', 'Transactions'), icon: ReceiptText },
    { id: 'add', label: t('add', 'Add'), icon: Plus, isAction: true },
    { id: 'reports', label: t('reports', 'Insights'), icon: BarChart2 },
    { id: 'settings', label: t('more', 'More'), icon: LayoutGrid }
  ];

  const navContent = (
    <div className="fixed bottom-0 left-0 right-0 z-40 max-w-lg mx-auto px-4 pb-safe pointer-events-none lg:hidden">
      <nav
        aria-label="Mobile Navigation"
        className="relative overflow-hidden pointer-events-auto mb-2 bg-[#0B1220]/95 dark:bg-white/95 backdrop-blur-xl rounded-full px-2.5 py-2 shadow-[0_14px_34px_-6px_rgba(11,18,32,0.5)] dark:shadow-[0_14px_34px_-6px_rgba(0,0,0,0.65)] border border-white/10 dark:border-slate-200 flex items-center justify-between"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          if (item.isAction) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  try { navigator?.vibrate?.(10); } catch {}
                  onOpenAddExpense();
                }}
                aria-label="Add Transaction"
                className="w-11 h-11 rounded-full bg-[#1D72B8] hover:bg-[#19629E] text-white flex items-center justify-center shadow-md shadow-blue-900/40 active:scale-90 transition-transform duration-100 cursor-pointer touch-manipulation"
              >
                <Icon size={21} strokeWidth={2.5} />
              </button>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                try { navigator?.vibrate?.(8); } catch {}
                onTabChange(item.id);
              }}
              aria-label={item.label}
              title={item.label}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer active:scale-90 touch-manipulation ${
                isActive
                  ? 'bg-white text-[#0B1220] dark:bg-[#0B1220] dark:text-white shadow-sm'
                  : 'text-slate-400 hover:text-white dark:text-slate-500 dark:hover:text-[#0B1220]'
              }`}
            >
              <Icon size={19} strokeWidth={isActive ? 2.4 : 1.9} />
            </button>
          );
        })}
      </nav>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(navContent, document.body);
  }
  return navContent;
}

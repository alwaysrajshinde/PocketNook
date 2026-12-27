import React, { useState, useEffect } from 'react';
import { ShieldCheck, FileText, Check } from 'lucide-react';
import { APP_INKED_VERSION } from '../constants/version';
import BottomSheet from './common/BottomSheet';

export default function LegalModal({ isOpen, onClose, initialTab = 'privacy' }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={activeTab === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      subtitle={`PocketNook · ${APP_INKED_VERSION}`}
      icon={activeTab === 'privacy' ? <ShieldCheck size={18} /> : <FileText size={18} />}
      maxWidthClass="sm:max-w-lg"
      footer={
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400 truncate">
            Contact: <a href="mailto:raaajshinde@gmail.com" className="text-[#1D72B8] hover:underline">raaajshinde@gmail.com</a>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#1D72B8] hover:bg-[#19629E] text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Check size={14} />
            <span>Close</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-white dark:bg-[#111B2E] text-[#1D72B8] dark:text-[#60A5FA] shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-white dark:bg-[#111B2E] text-[#1D72B8] dark:text-[#60A5FA] shadow-xs'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Terms of Service
          </button>
        </div>

        <div className="space-y-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {activeTab === 'privacy' ? (
            <>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">1. Data We Store</h4>
                <p>
                  PocketNook stores your account email, display name, transactions, categories, and budget preferences so your ledger stays synced across your devices. We never sell or share your financial data with advertisers.
                </p>
              </section>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">2. Storage &amp; Security</h4>
                <p>
                  Data is stored locally on your device for offline access and synced over HTTPS to your isolated Firebase account.
                </p>
              </section>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">3. Export &amp; Control</h4>
                <p>
                  You can export your complete history anytime in Excel (.xlsx), JSON, or Google Sheets from Backup &amp; Export.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">1. Personal Use</h4>
                <p>
                  PocketNook is provided for personal expense tracking and budgeting. Do not use the app for unlawful activity or attempt to access other users&apos; data.
                </p>
              </section>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">2. Not Financial Advice</h4>
                <p>
                  Reports, budgets, and pace estimates are informational summaries only and do not constitute financial, tax, or legal advice.
                </p>
              </section>
              <section className="space-y-1">
                <h4 className="font-bold text-slate-900 dark:text-white">3. Backups</h4>
                <p>
                  While PocketNook syncs to the cloud, we recommend keeping periodic Excel or JSON exports of your records.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

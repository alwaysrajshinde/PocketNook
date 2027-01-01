import React from 'react';
import PocketNookLogo from './PocketNookLogo';
import BottomSheet from './common/BottomSheet';
import { ExternalLink, BookOpen, CalendarClock, Zap, FileSpreadsheet } from 'lucide-react';
import {
  APP_VERSION,
  APP_RELEASE_TIME,
  APP_SHORT_DATE
} from '../constants/version';

export default function ReleaseNotesModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const cleanVersion = String(APP_VERSION || '').startsWith('v')
    ? APP_VERSION
    : `v${APP_VERSION}`;

  const highlights = [
    {
      icon: BookOpen,
      color: '#1D72B8',
      title: 'Neo-Bank Passbook',
      desc: 'Frozen header & tabs, month switcher, and top-bar multi-select.'
    },
    {
      icon: CalendarClock,
      color: '#0EA5E9',
      title: 'Custom Salary Cycle',
      desc: 'Start your monthly budget on the 1st, 15th, 25th, or Last Day.'
    },
    {
      icon: Zap,
      color: '#10B981',
      title: 'Speed Chips & Clean Income',
      desc: 'Save 1-tap chips from Add Expense and log income without clutter.'
    },
    {
      icon: FileSpreadsheet,
      color: '#8B5CF6',
      title: 'Google Sheets Sync',
      desc: 'Export transactions and monthly summaries directly to Sheets.'
    }
  ];

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="About PocketNook"
      subtitle={`${cleanVersion} · ${APP_SHORT_DATE}, ${APP_RELEASE_TIME}`}
      icon={<PocketNookLogo size={22} />}
      footer={
        <div className="flex items-center justify-between gap-2">
          <a
            href="https://github.com/alwaysrajshinde/PocketNook"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D72B8] dark:text-[#60A5FA] hover:underline truncate"
          >
            <span>Source on GitHub</span>
            <ExternalLink size={12} />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 bg-[#1D72B8] hover:bg-[#165C96] text-white rounded-full text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Identity Summary */}
        <div className="rounded-2xl bg-[#F4F7FB] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 p-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-extrabold text-[#0B1220] dark:text-white">
              Offline-first Expense &amp; Passbook
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Private local ledger with encrypted Firestore cloud sync.
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-[#1D72B8]/12 text-[#1D72B8] dark:text-[#60A5FA] text-[11px] font-extrabold tabular-nums shrink-0">
            {cleanVersion}
          </span>
        </div>

        {/* Release Highlights (Single clean divide-y card) */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
            What&apos;s New
          </div>
          <div className="rounded-2xl bg-white dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="px-3.5 py-2.5 flex items-start gap-3">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${item.color}18`, color: item.color }}
                  >
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0B1220] dark:text-white">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {item.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}

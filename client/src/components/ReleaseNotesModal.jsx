import React from 'react';
import PocketNookLogo from './PocketNookLogo';
import BottomSheet from './common/BottomSheet';
import { ExternalLink } from 'lucide-react';
import {
  APP_VERSION,
  APP_RELEASE_TIME,
  APP_SHORT_DATE
} from '../constants/version';

export default function ReleaseNotesModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const changelog = [
    'Redesigned Reports with inline category & payment channel previews.',
    'Inline transaction preview inside Categories without leaving the list.',
    '1-click category creation while adding an expense.',
    'Google Sheets live export and Gmail bank/UPI alert sync.'
  ];

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="About PocketNook"
      subtitle={`v${APP_VERSION} · ${APP_SHORT_DATE}, ${APP_RELEASE_TIME}`}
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
            className="py-2 px-5 bg-[#1D72B8] hover:bg-[#165C96] text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          PocketNook is an offline-first personal expense tracker with cloud sync, receipt sharing, and Google Sheets export.
        </p>

        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            What&apos;s New
          </div>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
            {changelog.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-100 dark:border-white/5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#1D72B8] dark:bg-[#60A5FA] mt-1.5 shrink-0" />
                <span className="leading-relaxed">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </BottomSheet>
  );
}

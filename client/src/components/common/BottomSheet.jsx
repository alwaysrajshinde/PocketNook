import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useKeyboardHeight from '../../hooks/useKeyboardHeight';

/**
 * Unified PocketNook Centered Dialog Shell
 * - Single-surface white / dark-navy card matching Home & Analytics
 * - Centered on all screen sizes with smooth scale-in animation
 */
export default function BottomSheet({
  isOpen,
  onClose,
  title,
  subtitle = null,
  icon = null,
  headerExtra = null,
  children,
  footer = null,
  maxWidthClass = 'sm:max-w-md',
  zIndexClass = 'z-[10040]'
}) {
  const keyboardHeight = useKeyboardHeight(isOpen);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in`}
      style={{ paddingBottom: keyboardHeight > 0 ? `${keyboardHeight + 16}px` : undefined }}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Dialog'}
        className={`relative z-10 w-full max-w-md ${maxWidthClass} bg-white dark:bg-[#111B2E] rounded-3xl shadow-2xl overflow-hidden max-h-[84dvh] flex flex-col animate-scale-in`}
        style={{ overscrollBehavior: 'contain' }}
      >
        {(title || onClose) && (
          <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              {title && (
                <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white tracking-tight truncate">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {headerExtra}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 flex items-center justify-center text-slate-500 dark:text-slate-300 transition-all cursor-pointer shrink-0 active:scale-90"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 pb-5 space-y-3 animate-tab-content">
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-white/5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

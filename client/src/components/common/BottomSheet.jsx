import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import useKeyboardHeight from '../../hooks/useKeyboardHeight';

/**
 * Unified PocketNook BottomSheet / Modal Shell
 * Portals to document.body, enforces overscrollBehavior: 'contain',
 * consistent safe-area padding, drag handle, and header layout.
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
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartYRef = useRef(null);

  useEffect(() => {
    if (!isOpen) setDragOffsetY(0);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 animate-fade-in`}
      style={{ paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined }}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : 'Dialog'}
        className={`relative z-10 w-full ${maxWidthClass} soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl sm:shadow-2xl border border-white/60 dark:border-white/10 overflow-hidden animate-slide-up max-h-[90%] sm:max-h-[88dvh] flex flex-col`}
        style={{
          overscrollBehavior: 'contain',
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined
        }}
      >
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0 cursor-grab"
          onTouchStart={(e) => { dragStartYRef.current = e.touches[0].clientY; }}
          onTouchMove={(e) => {
            if (dragStartYRef.current === null) return;
            const dy = e.touches[0].clientY - dragStartYRef.current;
            if (dy > 0) setDragOffsetY(dy);
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 85) {
              setDragOffsetY(0);
              onClose?.();
            } else {
              setDragOffsetY(0);
            }
            dragStartYRef.current = null;
          }}
        >
          <span className="w-10 h-1 rounded-full bg-slate-300/80 dark:bg-white/20" />
        </div>

        {(title || onClose) && (
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200/60 dark:border-white/10 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {icon && (
                <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  {icon}
                </div>
              )}
              <div className="min-w-0">
                {title && (
                  <h3 className="text-sm font-extrabold text-[#0B1220] dark:text-white truncate">
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {headerExtra}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="w-8 h-8 rounded-full bg-white/80 hover:bg-white dark:bg-white/10 dark:hover:bg-white/15 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {children}
        </div>

        {footer && (
          <div className="px-4 py-3 pb-safe bg-white/95 dark:bg-[#0B1220]/95 border-t border-slate-200/70 dark:border-white/10 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

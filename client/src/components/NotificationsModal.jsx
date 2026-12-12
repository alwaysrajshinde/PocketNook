import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Bell,
  AlertTriangle,
  CheckCircle,
  ShieldCheck,
  CheckCheck,
  Sparkles,
  ArrowRight,
  Check,
  Trash2,
  Clock
} from 'lucide-react';
import { APP_VERSION } from '../constants/version';
import notificationService from '../services/notificationService';

function formatRelativeTime(ts) {
  if (!ts) return 'Now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function getIconForNotification(n) {
  if (n.type === 'update') return Sparkles;
  if (n.type === 'warning') return AlertTriangle;
  if (n.type === 'success') return CheckCircle;
  if (n.type === 'reminder') return Clock;
  return ShieldCheck;
}

export default function NotificationsModal({
  isOpen,
  onClose,
  onClearUnread,
  onNavigate
}) {
  const [notifFilter, setNotifFilter] = useState('all'); // 'all' | 'alerts' | 'reminders' | 'updates'
  const [notifications, setNotifications] = useState([]);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    try {
      const unsubscribe = notificationService.subscribe((snapshot) => {
        setNotifications(snapshot.notifications || []);
        setLoadError(null);
      });
      return unsubscribe;
    } catch (err) {
      setLoadError(err?.message || 'Unable to load notifications');
      return undefined;
    }
  }, []);

  if (!isOpen) return null;

  const unreadNotifications = notifications.filter((n) => !n.read);
  const hasUnread = unreadNotifications.length > 0;

  const handleMarkAsRead = (e, id) => {
    e.stopPropagation();
    notificationService.markAsRead(id);
    if (unreadNotifications.length <= 1 && onClearUnread) {
      onClearUnread();
    }
  };

  const handleDismiss = (e, id) => {
    e.stopPropagation();
    notificationService.dismissNotification(id);
  };

  const handleMarkAllRead = () => {
    notificationService.markAllAsRead();
    try {
      localStorage.setItem('expense_tracker_last_seen_version', APP_VERSION);
    } catch {}
    if (onClearUnread) onClearUnread();
  };

  const handleClearAll = () => {
    notificationService.clearAllNotifications();
    if (onClearUnread) onClearUnread();
  };

  const handleCardTap = (n) => {
    notificationService.markAsRead(n.id);
    if (onNavigate && n.route) {
      onClose();
      onNavigate(n.route, n);
    } else {
      notificationService.handleNotificationTap(n);
      onClose();
    }
  };

  const filtered = notifications.filter((n) => {
    if (notifFilter === 'alerts') return n.type === 'warning';
    if (notifFilter === 'reminders') return n.type === 'reminder' || n.category === 'sync' || n.category === 'backup';
    if (notifFilter === 'updates') return n.type === 'update' || n.type === 'success';
    return true;
  });

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative w-full sm:max-w-md soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-4 sm:p-5 pb-safe z-10 space-y-4 border border-white/50 dark:border-white/10 animate-scale-in max-h-[88dvh] flex flex-col"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/60 dark:border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
              <Bell size={15} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">Notifications</h3>
                {hasUnread && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#1D72B8] text-white shrink-0">
                    {unreadNotifications.length}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {hasUnread && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-2 sm:px-2.5 py-1 min-h-[30px] rounded-full bg-white/80 dark:bg-white/10 text-[10px] sm:text-[11px] font-bold text-[#1D72B8] dark:text-[#93C5FD] hover:bg-white flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCheck size={11} />
                <span>Read all</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                title="Clear all notifications"
                aria-label="Clear all notifications"
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/80 hover:bg-rose-50 dark:bg-white/10 dark:hover:bg-rose-500/20 flex items-center justify-center text-slate-500 hover:text-rose-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/80 hover:bg-white dark:bg-white/10 dark:hover:bg-white/15 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'all', label: 'All' },
            { id: 'alerts', label: 'Alerts' },
            { id: 'reminders', label: 'Reminders' },
            { id: 'updates', label: 'Updates' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setNotifFilter(tab.id)}
              className={`px-3.5 min-h-[34px] py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                notifFilter === tab.id
                  ? 'bg-[#0B1220] dark:bg-[#1D72B8] text-white shadow-xs'
                  : 'bg-white/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notifications List */}
        <div className="space-y-2.5 max-h-[56vh] overflow-y-auto pr-0.5">
          {loadError ? (
            <div className="py-8 text-center space-y-1.5">
              <AlertTriangle size={28} className="mx-auto text-amber-500" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Unable to load notifications</p>
              <p className="text-[11px] text-slate-400">{loadError}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center space-y-1.5">
              <CheckCircle size={28} className="mx-auto text-emerald-500" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">All caught up!</p>
              <p className="text-[11px] text-slate-400">No active notifications in this view</p>
            </div>
          ) : (
            filtered.map((n, idx) => {
              const Icon = getIconForNotification(n);
              const isRead = Boolean(n.read);
              const isFeatured = idx === 0 && !isRead;

              return (
                <div
                  key={n.id}
                  onClick={() => handleCardTap(n)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardTap(n);
                    }
                  }}
                  className={`p-3.5 rounded-2xl border transition-all space-y-1.5 cursor-pointer ${
                    isFeatured
                      ? 'dark-matte-card text-white border-white/10 shadow-md'
                      : isRead
                      ? 'border-white/50 dark:border-white/5 bg-white/55 dark:bg-white/[0.03] opacity-75'
                      : 'border-white/80 dark:border-white/10 border-l-[3px] border-l-[#1D72B8] bg-white/95 dark:bg-[#111B2E] shadow-xs hover:border-blue-300/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isFeatured
                          ? 'bg-white/15 text-sky-300'
                          : n.type === 'warning'
                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : n.type === 'success'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-[#1D72B8]/12 text-[#1D72B8] dark:text-[#93C5FD]'
                      }`}>
                        <Icon size={14} />
                      </span>
                      <span
                        className={`text-xs font-bold line-clamp-2 leading-snug ${
                          isFeatured
                            ? 'text-white'
                            : isRead
                            ? 'text-slate-700 dark:text-slate-300'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {n.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] font-medium ${isFeatured ? 'text-slate-300' : 'text-slate-400'}`}>
                        {formatRelativeTime(n.createdAt)}
                      </span>
                      {!isRead ? (
                        <button
                          type="button"
                          onClick={(e) => handleMarkAsRead(e, n.id)}
                          title="Mark as read"
                          aria-label={`Mark ${n.title} as read`}
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                            isFeatured
                              ? 'bg-white/15 hover:bg-white/25 text-white'
                              : 'bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/50 text-[#1D72B8] dark:text-[#93C5FD]'
                          }`}
                        >
                          <Check size={12} strokeWidth={2.5} />
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400 font-semibold flex items-center gap-0.5">
                          <Check size={10} />
                          <span>Read</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => handleDismiss(e, n.id)}
                        title="Dismiss"
                        aria-label={`Dismiss ${n.title}`}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isFeatured
                            ? 'text-slate-300 hover:bg-white/15 hover:text-white'
                            : 'text-slate-400 hover:bg-slate-100 hover:text-rose-500 dark:hover:bg-white/10'
                        }`}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>

                  <p className={`text-xs leading-relaxed pl-[38px] ${isFeatured ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'}`}>
                    {n.body}
                  </p>

                  {n.actionText && (
                    <div className="pl-[38px] pt-0.5">
                      <span
                        className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                          isFeatured ? 'text-blue-300' : 'text-[#1D72B8] dark:text-[#93C5FD]'
                        }`}
                      >
                        <span>{n.actionText}</span>
                        <ArrowRight size={12} />
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

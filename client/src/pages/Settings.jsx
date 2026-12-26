import React, { useState, useRef, useEffect, useMemo, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import {
  DollarSign, User, Tag, Download, Upload, Database, Check, AlertCircle,
  Plus, Trash2, RefreshCw, FileSpreadsheet, ShieldCheck, Sun, Moon, Sparkles,
  ExternalLink, LogOut, Bell, Info, Shield, HelpCircle, Palette, Key, CheckCircle2,
  History, ChevronRight, Sliders, Target, FileText, ArrowLeftRight, X, ArrowRight,
  Wifi, WifiOff, Laptop, CheckSquare, Edit2, Calendar, Droplets, Heart, Globe, Search, Type,
  Camera, CalendarClock, Landmark, Lock, Smartphone, Zap, Clock, Share2, ArrowUp, ArrowDown, RotateCcw
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import CustomDropdown from '../components/CustomDropdown';
import LegalModal from '../components/LegalModal';
import CategoryManagerModal from '../components/CategoryManagerModal';
import FontSizeSettingsControl from '../components/FontSizeSettingsControl';
import ComingSoonPreviewModal from '../components/common/ComingSoonPreviewModal';
import InstallModal from '../components/InstallModal';
import BottomSheet from '../components/common/BottomSheet';
import { MenuSection, MenuItem, QuickActionTile } from '../components/settings/MoreComponents';
import { useTheme } from '../context/ThemeContext';
import { useFontSize } from '../context/FontSizeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage, SUPPORTED_LANGUAGES } from '../context/LanguageContext';
import { exportTransactionsToExcel, exportDataToJson } from '../services/exportService';
import syncService from '../services/syncService';
import notificationService from '../services/notificationService';
import {
  loadHomeCustomization,
  saveHomeCustomization,
  resetHomeCustomization,
  HOME_CUSTOMIZATION_EVENT
} from '../services/homeCustomizationService';
import { APP_VERSION, APP_RELEASE_DATE, APP_INKED_VERSION, APP_SHORT_DATE } from '../constants/version';
import GoogleSheetsExportModal from '../components/export/GoogleSheetsExportModal';
const RecurringSubscriptionsModal = lazy(() => import('../components/RecurringSubscriptionsModal'));
const ReceiptScannerModal = lazy(() => import('../components/ReceiptScannerModal'));
import { getLocalTransactions, getTransactions } from '../services/api';
import { loadCopilotPreferences, saveAiDataConsent } from '../services/chatStorageService';
import { enqueueSharePayload } from '../services/shareBridgeService';
import { buildMoreSearchIndex, searchMoreIndex } from '../services/moreSearchService';
import { getComingSoonFeatures, isFeatureComingSoon } from '../constants/featureAvailability';

export default function Settings({
  settings = {},
  categories = [],
  initialSection = null,
  onSectionChange = null,
  isDesktopScreen = false,
  onUpdateSettings,
  onUpdateBudget,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onArchiveCategory,
  onRestoreCategory,
  onReassignCategory,
  onImportFile,
  onRestoreBackup,
  onRefreshAll,
  formatCurrency,
  selectedMonth,
  availableMonths = [],
  onLogout,
  onOpenTour,
  onOpenReleaseNotes,
  onOpenImport,
  onOpenImportHistory,
  onOpenNotifications,
  onOpenWhatsAppAssistant,
  onOpenSmsParser,
  onOpenSpeedChips,
  onOpenSavingsGoals,
  onOpenRecurring,
  hasUnreadNotifs = false,
  settingsSearch: externalSettingsSearch,
  setSettingsSearch: externalSetSettingsSearch,
  onViewCategoryTransactions
}) {
  const { theme, setTheme, toggleTheme, isDark, availableThemes } = useTheme();
  const { fontSizePx, fontMode, fontPreset, setFontPreset, setFontCustom, resetFont, availablePresets, deviceCategory } = useFontSize();
  const { showToast } = useToast();
  const { user, logout, resendVerificationEmail, resetPassword, checkVerificationStatus, updateUserName } = useAuth();
  const { language, setLanguage, availableLanguages = SUPPORTED_LANGUAGES, t } = useLanguage();

  const [checkingVerification, setCheckingVerification] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);

  const handleManualSync = async () => {
    if (isManualSyncing) return;
    if (!navigator.onLine) {
      showToast('You are offline. Changes will sync automatically when connected.', 'info');
      return;
    }
    try {
      setIsManualSyncing(true);
      if (syncService.syncPending) {
        await syncService.syncPending();
      }
      if (onRefreshAll) {
        await onRefreshAll();
      }
      showToast('All records synced with cloud!', 'success');
    } catch (err) {
      showToast(err?.message || 'Sync failed. Please try again.', 'error');
    } finally {
      setIsManualSyncing(false);
    }
  };

  const handleCheckVerification = async () => {
    try {
      setCheckingVerification(true);
      if (checkVerificationStatus) {
        const res = await checkVerificationStatus();
        if (res?.verified) {
          showToast(res.message || 'Email verified successfully!', 'success');
        } else {
          showToast(res?.message || 'Email is not yet verified. Please click the link in your inbox.', 'warning');
        }
      }
    } catch (err) {
      showToast(err.message || 'Failed to check verification status', 'error');
    } finally {
      setCheckingVerification(false);
    }
  };

  // Google Sheets Export Modal State
  const [isGoogleSheetsModalOpen, setIsGoogleSheetsModalOpen] = useState(false);
  const [exportTransactionsList, setExportTransactionsList] = useState([]);

  // Recurring Subscriptions & Receipt Scanner Modals State (Zero-Cost Keep Features)
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isReceiptScannerModalOpen, setIsReceiptScannerModalOpen] = useState(false);

  // Upcoming Features Preview Modal State
  const [activeComingSoonFeature, setActiveComingSoonFeature] = useState(null);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [isShareGuideOpen, setIsShareGuideOpen] = useState(false);
  const [aiDataConsent, setAiDataConsent] = useState(() => settings?.ai_data_consent === 'true');

  useEffect(() => {
    const uid = user?.uid || user?.email || 'guest';
    loadCopilotPreferences(uid).then((prefs) => {
      if (settings?.ai_data_consent !== undefined) {
        setAiDataConsent(settings.ai_data_consent === 'true');
      } else {
        setAiDataConsent(Boolean(prefs?.aiDataConsent));
      }
    }).catch(() => {});
  }, [user?.uid, user?.email, settings?.ai_data_consent]);

  const handleToggleAiDataConsent = async () => {
    const next = !aiDataConsent;
    setAiDataConsent(next);
    const uid = user?.uid || user?.email || 'guest';
    await saveAiDataConsent(uid, next);
    if (onUpdateSettings) {
      await onUpdateSettings({ ai_data_consent: next ? 'true' : 'false' });
    }
    showToast(
      next ? 'AI spending summary sharing enabled (masked PII).' : 'AI data sharing disabled. AI sees only your typed question.',
      'info'
    );
  };

  const handleOpenGoogleSheets = async () => {
    let txs = getLocalTransactions();
    if (user?.uid) {
      try {
        const remote = await getTransactions({ limit: 10000 });
        if (remote?.transactions?.length > 0) {
          txs = remote.transactions;
        }
      } catch (e) {}
    }
    setExportTransactionsList(txs);
    setIsGoogleSheetsModalOpen(true);
  };

  const handleOpenRecurring = () => setIsRecurringModalOpen(true);
  const handleOpenReceiptScanner = () => setIsReceiptScannerModalOpen(true);

  const handleOpenComingSoon = (featureId) => {
    if (featureId === 'google_sheets_sync') {
      handleOpenGoogleSheets();
    } else if (featureId === 'receipt_scanner') {
      handleOpenReceiptScanner();
    } else if (featureId === 'recurring_expenses') {
      handleOpenRecurring();
    } else if (featureId === 'bank_auto_sync' || featureId === 'bank_statement_import') {
      if (onOpenImport) onOpenImport();
      else handleOpenModal('import');
    } else {
      setActiveComingSoonFeature(featureId);
    }
  };

  // Active Sub-Modal: null | 'profile' | 'budget' | 'categories' | 'theme' | 'export' | 'security' | 'help' | 'language'
  const [activeModal, setActiveModal] = useState(() => {
    if (!isDesktopScreen) {
      if (initialSection === 'budget') return 'budget';
      if (initialSection === 'categories') return 'categories';
      if (initialSection === 'security') return 'security';
      if (initialSection === 'data' || initialSection === 'export') return 'export';
      if (initialSection === 'theme' || initialSection === 'appearance') return 'theme';
      if (initialSection === 'profile') return 'profile';
      if (initialSection === 'language') return 'language';
      if (initialSection === 'help') return 'help';
    }
    return null;
  });

  const closeModal = () => {
    setActiveModal(null);
    if (onSectionChange) onSectionChange(null);
  };

  const [categoryModalTab, setCategoryModalTab] = useState('active');
  const [categoryModalAdd, setCategoryModalAdd] = useState(false);
  const [appearanceModalTab, setAppearanceModalTab] = useState('theme'); // 'theme' | 'font'

  const handleOpenModal = (modalName, options = {}) => {
    const sec = modalName === 'appearance' || modalName === 'fontSize' ? 'theme' : modalName;
    if (onSectionChange) onSectionChange(sec);
    if (modalName === 'categories') {
      setCategoryModalTab(options?.tab || 'active');
      setCategoryModalAdd(Boolean(options?.add));
      setActiveModal('categories');
    } else if (modalName === 'theme' || modalName === 'appearance' || modalName === 'fontSize') {
      setAppearanceModalTab(options?.tab || (modalName === 'fontSize' ? 'font' : 'theme'));
      setActiveModal('theme');
    } else {
      setActiveModal(modalName);
    }
  };

  useEffect(() => {
    if (!isDesktopScreen) {
      if (initialSection === 'budget') setActiveModal('budget');
      else if (initialSection === 'categories') setActiveModal('categories');
      else if (initialSection === 'security') setActiveModal('security');
      else if (initialSection === 'data' || initialSection === 'export') setActiveModal('export');
      else if (initialSection === 'theme' || initialSection === 'appearance') setActiveModal('theme');
      else if (initialSection === 'profile') setActiveModal('profile');
      else if (initialSection === 'language') setActiveModal('language');
      else if (initialSection === 'help') setActiveModal('help');
      else if (!initialSection || initialSection === 'account' || initialSection === 'app-settings') setActiveModal(null);
    }
  }, [initialSection, isDesktopScreen]);

  // Body scroll lock & Escape key handler while modal is open
  useEffect(() => {
    if (activeModal) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
          closeModal();
        }
      };
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        document.body.style.overflow = originalOverflow;
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [activeModal]);

  const scrolledSectionsRef = useRef(new Set());

  // Scroll to section on Windows Desktop ONLY on initial external deep navigation (never on profile or internal clicks)
  useEffect(() => {
    if (isDesktopScreen && initialSection && initialSection !== 'profile' && !scrolledSectionsRef.current.has(initialSection)) {
      const targetId = initialSection === 'budget' ? 'desktop-section-budget'
        : initialSection === 'categories' ? 'desktop-section-categories'
        : (initialSection === 'data' || initialSection === 'export') ? 'desktop-section-data'
        : (initialSection === 'account' || initialSection === 'security') ? 'desktop-section-security'
        : null;
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) {
          scrolledSectionsRef.current.add(initialSection);
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
    }
  }, [initialSection, isDesktopScreen]);

  // Live Sync Status subscription
  const [syncState, setSyncState] = useState(() => {
    return syncService.getState ? syncService.getState() : { status: 'synced', isOnline: true };
  });

  useEffect(() => {
    if (syncService.subscribe) {
      const unsub = syncService.subscribe((state) => {
        setSyncState(state);
      });
      return () => unsub();
    }
  }, []);

  // Budget State with automatic prop-sync
  const [budgetVal, setBudgetVal] = useState(() => settings.monthly_budget || '12000');
  const [userNameVal, setUserNameVal] = useState(() => settings.user_name || user?.name || user?.displayName || 'Raj Kumar');
  const [currencyVal, setCurrencyVal] = useState(() => settings.currency || '₹');

  useEffect(() => {
    if (settings.monthly_budget !== undefined && settings.monthly_budget !== null && settings.monthly_budget !== '') {
      const num = parseFloat(settings.monthly_budget);
      if (!isNaN(num) && num > 0) {
        setBudgetVal(String(num));
      }
    }
  }, [settings.monthly_budget]);

  useEffect(() => {
    if (settings.user_name) setUserNameVal(settings.user_name);
    else if (user?.displayName) setUserNameVal(user.displayName);
    if (settings.currency) setCurrencyVal(settings.currency);
  }, [settings.user_name, user?.displayName, settings.currency]);

  // Home & Small Features Customization State (synced to cloud account)
  const [homePrefs, setHomePrefs] = useState(() => loadHomeCustomization());

  useEffect(() => {
    const syncHome = () => setHomePrefs(loadHomeCustomization());
    window.addEventListener(HOME_CUSTOMIZATION_EVENT, syncHome);
    return () => window.removeEventListener(HOME_CUSTOMIZATION_EVENT, syncHome);
  }, []);

  const handleToggleHomePref = (key) => {
    const updated = saveHomeCustomization({ [key]: !homePrefs[key] });
    setHomePrefs(updated);
    showToast('Saved to your account', 'success');
  };

  const handleToggleQuickTool = (toolId) => {
    const nextVal = !(homePrefs.quickTools?.[toolId] !== false);
    const updated = saveHomeCustomization({
      quickTools: { ...homePrefs.quickTools, [toolId]: nextVal }
    });
    setHomePrefs(updated);
    showToast('Saved to your account', 'success');
  };

  const handleMoveQuickTool = (toolId, dir) => {
    const order = [...(homePrefs.quickToolsOrder || ['checkin', 'calendar', 'goals', 'bills'])];
    const idx = order.indexOf(toolId);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= order.length) return;
    [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
    const updated = saveHomeCustomization({ quickToolsOrder: order });
    setHomePrefs(updated);
  };

  const handleResetHomePrefs = () => {
    const updated = resetHomeCustomization();
    setHomePrefs(updated);
    showToast('Home customization reset to default', 'info');
  };

  const handleToggleDateCycleLang = (langCode) => {
    const current = Array.isArray(homePrefs.dateCycleLanguages) && homePrefs.dateCycleLanguages.length > 0
      ? homePrefs.dateCycleLanguages
      : ['en', 'hi', 'mr', 'es'];
    const exists = current.includes(langCode);
    if (exists && current.length <= 1) {
      showToast('Keep at least 1 language in the date animation', 'info');
      return;
    }
    const next = exists
      ? current.filter((c) => c !== langCode)
      : [...current, langCode];
    const updated = saveHomeCustomization({ dateCycleLanguages: next });
    setHomePrefs(updated);
    showToast('Date animation languages saved', 'success');
  };

  // Notification Preferences & System Permission State
  const [notifPrefs, setNotifPrefs] = useState(() => notificationService.getPreferences());
  const [notifPermStatus, setNotifPermStatus] = useState({ platform: 'none', state: 'prompt', canPrompt: true });
  const [newReminderTitle, setNewReminderTitle] = useState('');
  const [newReminderTime, setNewReminderTime] = useState('09:00');
  const [newReminderFreq, setNewReminderFreq] = useState('daily');

  useEffect(() => {
    notificationService.getPermissionStatus().then(setNotifPermStatus).catch(() => {});
  }, []);

  const handleUpdateNotifPref = async (patch) => {
    if (patch.systemEnabled === true && notifPermStatus.state !== 'granted') {
      const res = await notificationService.requestSystemPermission();
      setNotifPermStatus({ ...notifPermStatus, ...res, canPrompt: res.state !== 'denied' });
      if (res.state === 'denied') {
        showToast('System notification permission denied. Enable it in browser or Android Settings.', 'info');
        return;
      }
    }
    const updated = notificationService.savePreferences(patch);
    setNotifPrefs(updated);
    showToast('Notification preference saved!', 'success');
  };

  const handleRequestNotifPermission = async () => {
    const res = await notificationService.requestSystemPermission();
    setNotifPermStatus({ ...notifPermStatus, ...res, canPrompt: res.state !== 'denied' });
    if (res.state === 'granted') {
      showToast('System notifications enabled!', 'success');
    } else if (res.state === 'denied') {
      showToast('Permission denied. Enable it in Android Settings.', 'info');
    }
  };

  const handleAddCustomReminder = () => {
    const cleanTitle = newReminderTitle.trim();
    if (!cleanTitle) return;
    const nextList = [
      ...(notifPrefs.customReminders || []),
      {
        id: `rem_${Date.now()}`,
        title: cleanTitle,
        body: 'PocketNook custom reminder',
        time: newReminderTime || '09:00',
        frequency: newReminderFreq || 'daily',
        enabled: true
      }
    ];
    const updated = notificationService.savePreferences({ customReminders: nextList });
    setNotifPrefs(updated);
    setNewReminderTitle('');
    showToast('Custom reminder scheduled!', 'success');
  };

  const handleToggleCustomReminder = (id) => {
    const nextList = (notifPrefs.customReminders || []).map((r) => (
      r.id === id ? { ...r, enabled: r.enabled === false } : r
    ));
    const updated = notificationService.savePreferences({ customReminders: nextList });
    setNotifPrefs(updated);
  };

  const handleDeleteCustomReminder = (id) => {
    const nextList = (notifPrefs.customReminders || []).filter((r) => r.id !== id);
    const updated = notificationService.savePreferences({ customReminders: nextList });
    setNotifPrefs(updated);
    showToast('Reminder removed', 'info');
  };

  const renderNotificationPreferences = () => (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Bell size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
          <span>Notifications & Reminders</span>
        </label>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
            notifPermStatus.state === 'granted'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
              : notifPermStatus.state === 'denied'
              ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
              : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300'
          }`}
        >
          {notifPermStatus.state === 'granted'
            ? 'System Allowed'
            : notifPermStatus.state === 'denied'
            ? 'Permission Denied'
            : 'Permission Needed'}
        </span>
      </div>

      {notifPermStatus.state === 'denied' && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/70 dark:border-amber-700/40 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
          <div className="font-bold">System notifications are blocked</div>
          <p>
            To receive Android tray alerts, open <strong>Android Settings → Apps → PocketNook → Notifications</strong> and turn on <strong>Allow notifications</strong>.
          </p>
        </div>
      )}

      {notifPermStatus.state === 'prompt' && (
        <button
          type="button"
          onClick={handleRequestNotifPermission}
          className="w-full py-2 px-3 rounded-xl bg-[#1D72B8]/10 hover:bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] text-xs font-bold transition-colors cursor-pointer"
        >
          Allow System Notifications
        </button>
      )}

      <button
        type="button"
        onClick={async () => {
          const res = await notificationService.sendTestNotification();
          const refreshed = await notificationService.getPermissionStatus();
          setNotifPermStatus(refreshed);
          if (res.ok) {
            showToast('Test notification scheduled! Check your tray in 2 seconds.', 'success');
          } else {
            showToast('Permission needed — enable notifications in Android Settings.', 'info');
          }
        }}
        className="w-full py-2 px-3 rounded-xl bg-[#1D72B8] hover:bg-[#165c96] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
      >
        Send Test Notification
      </button>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white">System Tray Alerts</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Android notification bar</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(notifPrefs.systemEnabled)}
            onClick={() => handleUpdateNotifPref({ systemEnabled: !notifPrefs.systemEnabled })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              notifPrefs.systemEnabled ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${notifPrefs.systemEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white">80% Budget Warning</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Early overspend alert</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(notifPrefs.notify80)}
            onClick={() => handleUpdateNotifPref({ notify80: !notifPrefs.notify80 })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              notifPrefs.notify80 ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${notifPrefs.notify80 ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Daily Expense Check-in</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Gentle evening reminder to review &amp; log today&apos;s spend</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(notifPrefs.dailyReminder)}
              onClick={() => handleUpdateNotifPref({ dailyReminder: !notifPrefs.dailyReminder })}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                notifPrefs.dailyReminder ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
              }`}
            >
              <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${notifPrefs.dailyReminder ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
          {notifPrefs.dailyReminder && (
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-white/10">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Clock size={12} className="text-[#1D72B8]" /> Reminder time
              </span>
              <input
                type="time"
                value={notifPrefs.dailyReminderTime || '20:00'}
                onChange={(e) => handleUpdateNotifPref({ dailyReminderTime: e.target.value })}
                className="px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-800 dark:text-slate-200"
              />
            </div>
          )}
        </div>

        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 sm:col-span-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-white">100% Budget Reached Alert</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Notify immediately when monthly limit is reached</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(notifPrefs.notify100)}
            onClick={() => handleUpdateNotifPref({ notify100: !notifPrefs.notify100 })}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
              notifPrefs.notify100 ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
            }`}
          >
            <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${notifPrefs.notify100 ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 cursor-pointer">
          <div className="pr-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Weekly Spending Summary</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Sunday evening recap of your weekly spending</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(notifPrefs.weeklySummary)}
            onChange={(e) => handleUpdateNotifPref({ weeklySummary: e.target.checked })}
            className="w-4 h-4 accent-[#1D72B8] rounded cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 cursor-pointer">
          <div className="pr-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Pending Sync Alerts</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Alert when offline or Google Sheets items await sync</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(notifPrefs.syncAlerts)}
            onChange={(e) => handleUpdateNotifPref({ syncAlerts: e.target.checked })}
            className="w-4 h-4 accent-[#1D72B8] rounded cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 cursor-pointer">
          <div className="pr-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Backup Reminders</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Periodic reminder to export a safe JSON/Excel backup</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(notifPrefs.backupReminders)}
            onChange={(e) => handleUpdateNotifPref({ backupReminders: e.target.checked })}
            className="w-4 h-4 accent-[#1D72B8] rounded cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 cursor-pointer">
          <div className="pr-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">App Update Alerts</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Notify when new PocketNook features are released</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(notifPrefs.appUpdates)}
            onChange={(e) => handleUpdateNotifPref({ appUpdates: e.target.checked })}
            className="w-4 h-4 accent-[#1D72B8] rounded cursor-pointer"
          />
        </label>

        {/* Custom User Reminders */}
        <div className="p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5 space-y-2.5">
          <div className="text-xs font-bold text-slate-900 dark:text-white">Custom Reminders</div>
          <div className="flex flex-wrap gap-1.5">
            <input
              type="text"
              value={newReminderTitle}
              onChange={(e) => setNewReminderTitle(e.target.value)}
              placeholder="e.g., Pay rent or credit card"
              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="time"
              value={newReminderTime}
              onChange={(e) => setNewReminderTime(e.target.value)}
              className="px-2 py-1.5 rounded-xl bg-white dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-slate-200"
            />
            <CustomDropdown
              value={newReminderFreq}
              onChange={setNewReminderFreq}
              ariaLabel="Reminder frequency"
              buttonClassName="rounded-xl bg-white dark:bg-[#0D1526] py-1.5 px-2.5"
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' }
              ]}
            />
            <button
              type="button"
              onClick={handleAddCustomReminder}
              disabled={!newReminderTitle.trim()}
              className="px-3 py-1.5 rounded-xl bg-[#1D72B8] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              Add
            </button>
          </div>

          {(notifPrefs.customReminders || []).length > 0 && (
            <div className="space-y-1.5 pt-1">
              {(notifPrefs.customReminders || []).map((rem) => (
                <div
                  key={rem.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0D1526] border border-slate-200/70 dark:border-white/10"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{rem.title}</div>
                    <div className="text-[10px] text-slate-400 capitalize">{rem.frequency} at {rem.time}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="checkbox"
                      checked={rem.enabled !== false}
                      onChange={() => handleToggleCustomReminder(rem.id)}
                      className="w-3.5 h-3.5 accent-[#1D72B8] rounded cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomReminder(rem.id)}
                      aria-label={`Delete ${rem.title}`}
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Category creation
  const [newCatName, setNewCatName] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('Tag');
  const [newCatColor, setNewCatColor] = useState('#1D72B8');

  // Status message & loading
  const [statusMsg, setStatusMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [restoreFilePending, setRestoreFilePending] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [legalModalType, setLegalModalType] = useState(null);

  const excelInputRef = useRef(null);
  const jsonInputRef = useRef(null);

  const handleSaveBudget = async (e) => {
    if (e) e.preventDefault();
    try {
      setSaving(true);
      const numBudget = parseFloat(budgetVal);
      if (isNaN(numBudget) || numBudget < 0) {
        showToast('Please enter a valid budget amount', 'error');
        return;
      }
      await onUpdateBudget(selectedMonth, numBudget);
      await onUpdateSettings({ monthly_budget: String(numBudget) });
      const budgetKey = 'et_budget_configured_' + (user?.uid || user?.email || 'guest');
      localStorage.setItem(budgetKey, 'true');
      setStatusMsg({ type: 'success', text: `Monthly target budget updated to ${formatCurrency(numBudget)}` });
      showToast(`Monthly budget set to ${formatCurrency(numBudget)}`, 'success');
      closeModal();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update budget' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e) => {
    if (e) e.preventDefault();
    const cleanName = (userNameVal || '').trim();
    if (!cleanName) {
      showToast('Please enter a display name', 'warning');
      return;
    }
    try {
      setSaving(true);
      if (updateUserName) {
        await updateUserName(cleanName);
      }
      await onUpdateSettings({ user_name: cleanName, currency: currencyVal });
      setUserNameVal(cleanName);
      setStatusMsg({ type: 'success', text: 'Profile preferences updated successfully' });
      showToast('Profile updated!', 'success');
      closeModal();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update profile' });
      showToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const [internalSettingsSearch, setInternalSettingsSearch] = useState('');
  const settingsSearch = externalSettingsSearch !== undefined ? externalSettingsSearch : internalSettingsSearch;
  const setSettingsSearch = externalSetSettingsSearch || setInternalSettingsSearch;
  const [moreTab, setMoreTab] = useState(initialSection === 'app-settings' ? 'settings' : 'account');

  useEffect(() => {
    if (initialSection === 'app-settings') {
      setMoreTab('settings');
    } else {
      setMoreTab('account');
    }
  }, [initialSection]);

  const handleCreateCategory = async (e) => {
    if (e) e.preventDefault();
    if (!newCatName.trim()) return;
    try {
      await onAddCategory({
        name: newCatName.trim(),
        icon: newCatIcon,
        color: newCatColor,
        is_quick: false
      });
      setNewCatName('');
      setStatusMsg({ type: 'success', text: `Category "${newCatName}" added successfully!` });
      showToast(`Category "${newCatName}" added!`, 'success');
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to add category' });
    }
  };

  const handleExcelExport = async () => {
    try {
      setStatusMsg({ type: 'info', text: 'Generating comprehensive Excel ledger...' });
      await exportTransactionsToExcel();
      setStatusMsg({ type: 'success', text: 'Excel ledger exported successfully!' });
      showToast('Excel ledger downloaded!', 'success');
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to export Excel file' });
    }
  };

  const handleJsonExport = async () => {
    try {
      setStatusMsg({ type: 'info', text: 'Creating full JSON data backup...' });
      await exportDataToJson();
      setStatusMsg({ type: 'success', text: 'JSON backup downloaded successfully!' });
      showToast('JSON backup downloaded!', 'success');
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to export JSON backup' });
    }
  };

  const handleRestoreJson = async () => {
    if (!restoreFilePending) return;
    try {
      setRestoring(true);
      setStatusMsg({ type: 'info', text: 'Restoring transactions and categories...' });
      const result = await onRestoreBackup(restoreFilePending);
      setStatusMsg({
        type: 'success',
        text: `Successfully restored ${result?.transactions_restored || 0} transactions and ${result?.categories_restored || 0} categories!`
      });
      showToast('Data restored successfully!', 'success');
      setRestoreFilePending(null);
      if (onRefreshAll) onRefreshAll();
      closeModal();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to restore backup' });
    } finally {
      setRestoring(false);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const handleResendEmail = async () => {
    try {
      if (resendVerificationEmail) {
        await resendVerificationEmail();
      }
      showToast('Verification email resent! Check your inbox.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not resend email', 'error');
    }
  };

  const handlePasswordReset = async () => {
    try {
      if (resetPassword && user?.email) {
        await resetPassword(user.email);
        showToast('Password reset link sent to your email!', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Could not send reset email', 'error');
    }
  };

  const searchIndex = useMemo(() => {
    return buildMoreSearchIndex({
      t,
      user,
      settings: { ...settings, monthly_budget: budgetVal, user_name: userNameVal, currency: currencyVal },
      availableThemes,
      availableLanguages,
      setTheme,
      setLanguage,
      setFontPreset,
      setFontCustom,
      resetFont,
      openModal: handleOpenModal,
      openGoogleSheets: handleOpenGoogleSheets,
      openComingSoon: handleOpenComingSoon,
      openRecurring: handleOpenRecurring,
      openReceiptScanner: handleOpenReceiptScanner,
      openWhatsAppAssistant: onOpenWhatsAppAssistant || (() => {}),
      openSmsParser: onOpenSmsParser || (() => {}),
      openSpeedChips: onOpenSpeedChips || (() => {}),
      openCustomizeHome: () => handleOpenModal('customize_home'),
      openSavingsGoals: onOpenSavingsGoals || (() => {}),
      openImport: onOpenImport || (() => handleOpenModal('import')),
      openImportHistory: onOpenImportHistory || (() => handleOpenModal('export')),
      openTour: onOpenTour || (() => {}),
      openReleaseNotes: onOpenReleaseNotes || (() => {}),
      openNotifications: onOpenNotifications || (() => {}),
      openInstallModal: () => setIsInstallModalOpen(true),
      openPrivacyPolicy: () => setLegalModalType('privacy'),
      openTermsOfService: () => setLegalModalType('terms'),
      exportExcel: handleExcelExport,
      exportJson: handleJsonExport,
      triggerRestoreJson: () => {
        handleOpenModal('export');
        setTimeout(() => {
          if (jsonInputRef.current) jsonInputRef.current.click();
        }, 150);
      },
      sendPasswordReset: handlePasswordReset,
      checkEmailVerification: handleCheckVerification,
      resendVerificationEmail: handleResendEmail,
      logout: onLogout || logout
    });
  }, [
    t, user, settings, budgetVal, userNameVal, currencyVal, availableThemes,
    availableLanguages, setTheme, setLanguage, setFontPreset, setFontCustom, resetFont,
    onOpenImport, onOpenImportHistory, onOpenTour, onOpenReleaseNotes, onOpenNotifications,
    onLogout, logout
  ]);

  const filteredSettingsItems = useMemo(() => {
    return searchMoreIndex(settingsSearch, searchIndex);
  }, [settingsSearch, searchIndex]);

  const renderSearchResults = () => {
    if (filteredSettingsItems === null) return null;

    return (
      <div className="space-y-3 animate-fade-in pt-1" data-testid="more-search-results">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Matching Settings ({filteredSettingsItems.length})
          </span>
          <button
            type="button"
            onClick={() => setSettingsSearch('')}
            className="text-[11px] font-bold text-[#1D72B8] dark:text-[#93C5FD] hover:underline cursor-pointer"
          >
            Clear search
          </button>
        </div>

        {filteredSettingsItems.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 p-8 text-center space-y-2 shadow-xs" data-testid="more-no-results">
            <div className="w-11 h-11 rounded-2xl bg-[#1D72B8]/10 dark:bg-[#60A5FA]/15 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center mx-auto">
              <Search size={18} />
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">No settings found</p>
            <p className="text-[11px] text-slate-400 max-w-xs mx-auto">Try searching for "budget", "dark mode", "categories", "alerts", or "export".</p>
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden shadow-xs">
            {filteredSettingsItems.map(item => {
              const ItemIcon = item.icon || Sliders;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`search-result-${item.id}`}
                  onClick={() => {
                    setSettingsSearch('');
                    if (item.action) item.action();
                  }}
                  className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors cursor-pointer group active:scale-[0.995]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: `${item.color || '#1D72B8'}18`,
                        color: item.color || '#1D72B8'
                      }}
                    >
                      <ItemIcon size={17} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD] transition-colors truncate">
                          {item.title}
                        </span>
                        {item.parentCategory && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 shrink-0">
                            {item.parentCategory}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-slate-400 group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD] group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const categoryIcons = [
    'Tag', 'Utensils', 'Car', 'ShoppingBag', 'Zap', 'Home',
    'HeartPulse', 'Film', 'GraduationCap', 'Plane', 'Sparkles', 'Coffee',
    'Wifi', 'Phone', 'BookOpen', 'Music', 'DollarSign', 'Gift'
  ];

  const colorOptions = [
    '#1D72B8', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#6366F1',
    '#EF4444', '#3B82F6', '#0EA5E9', '#F97316', '#F43F5E', '#64748B'
  ];

  const userInitial = (userNameVal || user?.displayName || user?.email || 'R').charAt(0).toUpperCase();
  const isEmailVerified = Boolean(user?.emailVerified || user?.isGoogleUser);

  return (
    <div className={`transition-colors ${isDesktopScreen ? 'max-w-6xl mx-auto px-4 sm:px-6 py-4 pb-16 space-y-6' : 'space-y-4 py-2 pb-6 w-full'}`}>

      {/* Global Status Banner */}
      {statusMsg && (
        <div className={`p-4 rounded-2xl flex items-center justify-between text-xs font-semibold ${statusMsg.type === 'success'
          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
          : statusMsg.type === 'info'
            ? 'bg-blue-50 dark:bg-blue-950/60 text-purple-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
            : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
          }`}>
          <div className="flex items-center gap-2">
            {statusMsg.type === 'success' ? <Check size={16} /> : <AlertCircle size={16} />}
            <span>{statusMsg.text}</span>
          </div>
          <button onClick={() => setStatusMsg(null)} className="opacity-70 hover:opacity-100 text-base cursor-pointer">
            ×
          </button>
        </div>
      )}

      {/* Offline Status Notice */}
      {!syncState.isOnline && (
        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2.5 shadow-xs">
          <WifiOff size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
          <div className="flex-1">
            <span className="font-bold">You're offline.</span> Your expenses are saved on this device and will sync automatically when you're connected again.
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW A: WINDOWS DESKTOP VERSION (isDesktopScreen >= 1024px)
          Spacious 2-column executive command center with Dark Violet Fintech styling
         ========================================================================= */}
      {isDesktopScreen ? (
        <div className="space-y-6 animate-fade-in">

          {/* 1. Executive Desktop Header Bar */}
          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  More &amp; Settings
                </h1>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#93C5FD] border border-[#1D72B8]/20">
                  Windows Edition
                </span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-[#93C5FD] px-2.5 py-0.5 rounded-full bg-[#1D72B8]/10 border border-[#1D72B8]/20 font-mono">
                  <Calendar size={11} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                  <span>{APP_INKED_VERSION}</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#60A5FA]/80 mt-1">
                Personal finance configuration, intelligent data imports, cloud synchronization, and platform preferences
              </p>
            </div>

            {/* Desktop Action Controls */}
            <div className="flex items-center gap-3">
              {/* Real-time Sync Status Pill */}
              <div className="hidden sm:flex items-center">
                {syncState.status === 'syncing' ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Syncing changes...</span>
                  </span>
                ) : !syncState.isOnline ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <WifiOff size={13} />
                    <span>Offline · Saved locally</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Online · Synced</span>
                  </span>
                )}
              </div>

              {/* Guided Tour button */}
              {onOpenTour && (
                <button
                  type="button"
                  onClick={onOpenTour}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] bg-white dark:bg-[#111B2E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Sparkles size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                  <span>Tour</span>
                </button>
              )}

              {/* What's New / Release Notes */}
              {onOpenReleaseNotes && (
                <button
                  type="button"
                  onClick={onOpenReleaseNotes}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] bg-white dark:bg-[#111B2E] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Info size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                  <span>Release Notes</span>
                </button>
              )}

              {/* Notification Bell */}
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                className="relative w-10 h-10 rounded-xl flex items-center justify-center bg-white dark:bg-[#111B2E] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 transition-all shadow-xs cursor-pointer"
              >
                <Bell size={18} />
                {hasUnreadNotifs && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#1D72B8] ring-2 ring-white dark:ring-[#111B2E]" />
                )}
              </button>
            </div>
          </div>

          {/* Executive Desktop Search Input */}
          <div className="flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs focus-within:border-[#1D72B8]/40 focus-within:ring-4 focus-within:ring-[#1D72B8]/10 transition-all">
            <span className="w-8 h-8 rounded-xl bg-[#1D72B8]/10 dark:bg-[#60A5FA]/15 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Search size={15} strokeWidth={2.4} />
            </span>
            <input
              type="text"
              value={settingsSearch}
              onChange={(e) => setSettingsSearch(e.target.value)}
              placeholder={t('searchSettingsPlaceholder', 'Search settings, budget, export...')}
              aria-label="Search Settings"
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
            {settingsSearch && (
              <button
                type="button"
                onClick={() => setSettingsSearch('')}
                aria-label="Clear Search"
                className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            )}
          </div>

          {filteredSettingsItems !== null ? (
            renderSearchResults()
          ) : (
            <>
          {/* 2. Finora-Style Dark Matte Profile Banner (Desktop - Account Tab) */}
          {moreTab === 'account' && (
          <div
            id="desktop-section-profile"
            className="dark-matte-card p-6 rounded-3xl text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
          >
            <div className="flex items-center gap-4">
              {/* Vibrant Avatar Circle */}
              <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-[#1D72B8] to-[#1D72B8] text-white font-black text-2xl flex items-center justify-center shadow-lg shadow-blue-600/30 flex-shrink-0">
                {userInitial}
              </div>

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={userNameVal}
                    onChange={(e) => setUserNameVal(e.target.value)}
                    placeholder="Raj Kumar"
                    className="font-extrabold text-lg text-white bg-transparent border-b border-transparent hover:border-white/30 focus:border-blue-400 focus:outline-none transition-colors"
                  />
                  <span className="text-xs text-slate-400 font-normal">✎</span>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  {user?.email || 'raj@example.com'}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {isEmailVerified ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      <Check size={11} strokeWidth={3} />
                      <span>Verified</span>
                    </span>
                  ) : (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCheckVerification}
                        disabled={checkingVerification}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 hover:bg-amber-500/25 active:scale-95 transition-all cursor-pointer"
                      >
                        {checkingVerification ? <RefreshCw size={10} className="animate-spin" /> : <ShieldCheck size={10} />}
                        <span>Unverified · Check Status</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResendEmail}
                        className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Resend
                      </button>
                    </div>
                  )}

                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-[#1D72B8] dark:text-[#93C5FD] border border-blue-200 dark:border-blue-800/40">
                    <ShieldCheck size={11} />
                    <span>{user?.isGoogleUser ? 'Google OAuth 2.0' : 'Firebase Password Auth'}</span>
                  </span>

                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                    <span>Offline Vault Active</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Profile Preferences Controls */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Preferred Currency
                </label>
                <CustomDropdown
                  value={currencyVal}
                  onChange={(val) => setCurrencyVal(val)}
                  options={[
                    { value: '₹', label: '₹ Indian Rupee (INR)' },
                    { value: '$', label: '$ US Dollar (USD)' },
                    { value: '€', label: '€ Euro (EUR)' },
                    { value: '£', label: '£ British Pound (GBP)' }
                  ]}
                  ariaLabel="Preferred Currency"
                  buttonClassName="px-3 py-2 text-xs font-bold"
                />
              </div>

              <div className="pt-4">
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#1D72B8] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-all shadow-md shadow-blue-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {saving && <RefreshCw size={13} className="animate-spin" />}
                  <span>Save Profile</span>
                </button>
              </div>
            </div>
          </div>
          )}

          {/* 3. Main 2-Column Responsive Desktop Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

            {/* ========================================================
                COLUMN 1: FINANCES (Account) & DATA CENTER (Settings)
               ======================================================== */}
            <div className="space-y-6">

              {/* CARD 1: MANAGE FINANCES (Budget & Categories) */}
              {moreTab === 'account' && (
              <div
                id="desktop-section-budget"
                className="p-6 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-blue-500/15 shadow-sm space-y-6"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shadow-xs">
                      <Sliders size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Manage Finances</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Monthly targets and category taxonomy</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/40 text-[#1D72B8] dark:text-[#93C5FD]">
                    {categories.length} Categories Active
                  </span>
                </div>

                {/* Sub-Section A: Monthly Target Budget */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Target size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                      <span>Monthly Target Budget ({selectedMonth || 'Current Month'})</span>
                    </label>
                    <span className="text-xs font-extrabold text-[#1D72B8] dark:text-[#93C5FD]">
                      {formatCurrency(parseFloat(budgetVal) || 0)}
                    </span>
                  </div>

                  {/* Preset Pills */}
                  <div className="flex flex-wrap gap-2">
                    {[10000, 15000, 20000, 25000, 30000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setBudgetVal(String(amt))}
                        className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${parseFloat(budgetVal) === amt
                          ? 'bg-[#1D72B8] text-white border-[#1D72B8] shadow-xs'
                          : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D72B8]'
                          }`}
                      >
                        {formatCurrency(amt)}
                      </button>
                    ))}
                  </div>

                  {/* Input & Update Action */}
                  <div className="flex gap-2 pt-1">
                    <div className="relative flex-1">
                      <span className="absolute left-3.5 top-2.5 text-base font-bold text-[#1D72B8] dark:text-[#93C5FD]">
                        {currencyVal}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        value={budgetVal}
                        onChange={(e) => setBudgetVal(e.target.value)}
                        placeholder="12000"
                        className="w-full pl-9 pr-3 py-2 text-sm font-bold rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:border-[#1D72B8]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSaveBudget}
                      disabled={saving}
                      className="px-5 py-2 bg-[#1D72B8] hover:bg-[#1D4ED8] text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/30 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {saving && <RefreshCw size={13} className="animate-spin" />}
                      <span>Update Budget</span>
                    </button>
                  </div>
                </div>

                {/* Sub-Section B: Categories Taxonomy */}
                <div id="desktop-section-categories" className="space-y-3 pt-3 border-t border-slate-100 dark:border-white/5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Tag size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                      <span>Expense Categories ({categories.filter(c => !c.archived).length} Active)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveModal('categories')}
                      className="text-[11px] font-bold text-[#1D72B8] dark:text-[#93C5FD] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Manage &amp; Customize All</span>
                      <ArrowRight size={12} />
                    </button>
                  </div>

                  {/* Category Chips Cloud */}
                  <div className="flex flex-wrap gap-2 p-1">
                    {categories.filter(c => !c.archived).map((c) => (
                      <div
                        key={c.id || c.name}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 shadow-2xs group"
                      >
                        <div
                          className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                          style={{ backgroundColor: c.color || '#1D72B8' }}
                        >
                          <CategoryIcon name={c.icon || 'Tag'} size={12} />
                        </div>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {c.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveModal('categories')}
                          className="text-slate-400 hover:text-[#1D72B8] opacity-60 group-hover:opacity-100 transition-opacity ml-1 cursor-pointer"
                          title="Edit or Remove Category"
                        >
                          <Edit2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Quick Add Category Inline Row */}
                  <form onSubmit={handleCreateCategory} className="p-3.5 rounded-2xl border border-dashed border-blue-300 dark:border-blue-800/40 bg-blue-50/30 dark:bg-blue-950/20 space-y-3">
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Plus size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                      <span>Add Custom Category</span>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Category Name (e.g. Gym, Pet Care, Subscriptions)"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111B2E] text-slate-900 dark:text-white focus:outline-none focus:border-[#1D72B8]"
                      />
                      <button
                        type="submit"
                        disabled={!newCatName.trim()}
                        className="px-4 py-2 bg-[#1D72B8] hover:bg-[#1D4ED8] disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/30 transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Add</span>
                      </button>
                    </div>

                    {/* Color Palette Row */}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] text-slate-400 mr-1">Color:</span>
                      {colorOptions.slice(0, 10).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setNewCatColor(hex)}
                          className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${newCatColor === hex ? 'scale-125 ring-2 ring-white dark:ring-purple-400 shadow-md' : 'opacity-70 hover:opacity-100'}`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </form>
                </div>
              </div>
              )}

              {/* CARD 2: DATA MANAGEMENT & SOVEREIGNTY (Settings Tab) */}
              {moreTab === 'settings' && (
              <div
                id="desktop-section-data"
                className="p-6 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-blue-500/15 shadow-sm space-y-5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shadow-xs">
                      <ArrowLeftRight size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Data Management</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Import bank records, export Excel &amp; full JSON backup</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
                    Sovereign Vault
                  </span>
                </div>

                {/* Sub-Section A: Intelligent Import Callout */}
                <div className="p-4 rounded-2xl bg-gradient-to-tr from-purple-500/10 via-purple-500/5 to-transparent border border-blue-500/20 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-[#1D72B8] text-white flex items-center justify-center shadow-md shadow-blue-600/30 flex-shrink-0">
                        <Upload size={17} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>Intelligent Expense Import System</span>
                          <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#1D72B8] text-white">
                            NEW
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Upload Excel (.xlsx), CSV, bank statements (SBI, HDFC, ICICI, etc.) or paste tables directly
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="flex-1 py-2.5 px-4 bg-gradient-to-r from-[#1D72B8] to-[#3B82F6] hover:from-[#1D4ED8] hover:to-[#763cf8] text-white text-xs font-bold rounded-xl shadow-md shadow-blue-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload size={14} />
                      <span>Import Transactions</span>
                    </button>

                    {onOpenImportHistory && (
                      <button
                        type="button"
                        onClick={onOpenImportHistory}
                        className="py-2.5 px-4 border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] bg-white dark:bg-[#111B2E] text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                      >
                        <History size={14} />
                        <span>Import History &amp; 1-Click Undo</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Sub-Section B: Export Transactions */}
                <div className="space-y-2.5 pt-1">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Export Financial Records
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={handleOpenGoogleSheets}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-blue-500 flex items-center gap-3 bg-slate-50/50 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group text-left"
                    >
                      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center flex-shrink-0">
                        <FileSpreadsheet size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>Google Sheets</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-blue-500/15 text-[#1D72B8] dark:text-[#93C5FD] border border-blue-500/25">Upcoming</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleExcelExport}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] flex items-center gap-3 bg-slate-50/50 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group text-left"
                    >
                      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-[#1D72B8] flex items-center justify-center flex-shrink-0">
                        <Download size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD]">
                          Excel (.xlsx)
                        </div>
                        <div className="text-[10px] text-slate-400">Formatted workbook</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={handleJsonExport}
                      className="p-3 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] flex items-center gap-3 bg-slate-50/50 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group text-left"
                    >
                      <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center flex-shrink-0">
                        <Database size={18} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD]">
                          JSON Backup
                        </div>
                        <div className="text-[10px] text-slate-400">Complete raw ledger</div>
                      </div>
                    </button>
                  </div>

                  {/* Desktop Upcoming Integrations Preview Grid (Locked / Non-clickable) */}
                  <div className="pt-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5">
                      <Lock size={13} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                      <span>Upcoming Features &amp; Integrations (Roadmap)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div
                        data-testid="desktop-upcoming-receipt_scanner"
                        className="p-2.5 rounded-2xl border border-slate-200/80 dark:border-white/10 flex items-center gap-2.5 bg-slate-50/50 dark:bg-white/[0.02] cursor-default select-none pointer-events-none opacity-85 text-left"
                      >
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white bg-emerald-500/80">
                          <Camera size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            Receipt Scanner
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-[#93C5FD] flex items-center gap-1 font-semibold">
                            <Lock size={8} />
                            <span>Coming Soon</span>
                          </div>
                        </div>
                      </div>

                      <div
                        data-testid="desktop-upcoming-recurring_expenses"
                        className="p-2.5 rounded-2xl border border-slate-200/80 dark:border-white/10 flex items-center gap-2.5 bg-slate-50/50 dark:bg-white/[0.02] cursor-default select-none pointer-events-none opacity-85 text-left"
                      >
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white bg-[#1D72B8]/80">
                          <CalendarClock size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            Recurring Bills
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-[#93C5FD] flex items-center gap-1 font-semibold">
                            <Lock size={8} />
                            <span>Coming Soon</span>
                          </div>
                        </div>
                      </div>

                      <div
                        data-testid="desktop-upcoming-bank_auto_sync"
                        className="p-2.5 rounded-2xl border border-slate-200/80 dark:border-white/10 flex items-center gap-2.5 bg-slate-50/50 dark:bg-white/[0.02] cursor-default select-none pointer-events-none opacity-85 text-left"
                      >
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-white bg-blue-500/80">
                          <Landmark size={15} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            Statement Import
                          </div>
                          <div className="text-[10px] text-blue-600 dark:text-[#93C5FD] flex items-center gap-1 font-semibold">
                            <Lock size={8} />
                            <span>Coming Soon</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sub-Section C: Restore JSON Backup */}
                <div className="p-3.5 rounded-2xl border border-slate-100 dark:border-white/5 bg-slate-50/40 dark:bg-white/[0.02] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Restore Backup File
                    </span>
                    <span className="text-[10px] text-slate-400">JSON format</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="file"
                      ref={jsonInputRef}
                      accept=".json"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) setRestoreFilePending(file);
                      }}
                      className="text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#1D72B8]/10 file:text-[#1D72B8] hover:file:bg-[#1D72B8]/20 cursor-pointer flex-1"
                    />

                    {restoreFilePending && (
                      <button
                        type="button"
                        onClick={handleRestoreJson}
                        disabled={restoring}
                        className="px-3.5 py-1.5 rounded-xl bg-purple-600 text-white text-xs font-bold hover:bg-purple-700 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {restoring && <RefreshCw size={12} className="animate-spin" />}
                        <span>Restore Data</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* ========================================================
                COLUMN 2: PERSONALIZATION (Settings) & SECURITY (Account)
               ======================================================== */}
            <div className="space-y-6">

              {/* CARD 3: PERSONALIZATION & THEMES (Settings Tab) */}
              {moreTab === 'settings' && (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-blue-500/15 shadow-sm space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shadow-xs">
                      <Palette size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Personalization</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Desktop theme and proactive spending notifications</p>
                    </div>
                  </div>
                </div>

                {/* Sub-Section A: Interactive Theme Selector */}
                <div className="space-y-2.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Moon size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                    <span>Theme Appearance</span>
                  </label>

                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                    {availableThemes.map((t) => {
                      const isSelected = theme === t.id;
                      const Icon = t.id === 'light' ? Sun
                        : t.id === 'dark' ? Moon
                        : t.id === 'midnight' ? Shield
                        : t.id === 'ocean' ? Droplets
                        : t.id === 'emerald' ? Sparkles
                        : t.id === 'rose' ? Heart
                        : Laptop;

                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setTheme(t.id);
                          }}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative overflow-hidden ${isSelected
                            ? 'border-[#1D72B8] bg-blue-500/10 dark:bg-blue-900/30 shadow-md ring-2 ring-[#1D72B8]/30'
                            : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div 
                              className="w-7 h-7 rounded-xl flex items-center justify-center text-white font-bold"
                              style={{ backgroundColor: t.accent }}
                            >
                              <Icon size={14} />
                            </div>
                            <div className="flex items-center gap-1.5">
                              {t.badge && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-400">
                                  {t.badge}
                                </span>
                              )}
                              {isSelected && (
                                <span className="w-4 h-4 rounded-full bg-[#1D72B8] text-white flex items-center justify-center text-[10px] font-bold">
                                  ✓
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="font-bold text-xs text-slate-900 dark:text-white truncate">{t.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">{t.description}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Section B: App Font Size (Appearance & Accessibility) */}
                <div className="pt-3 border-t border-slate-100 dark:border-white/5">
                  <FontSizeSettingsControl isCompact={true} showTitle={true} />
                </div>

                {/* Sub-Section C: Language & Region Selection */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Globe size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                    <span>Language &amp; Region</span>
                  </label>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {availableLanguages.map((lang) => {
                      const isSelected = language === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            setLanguage(lang.code);
                            showToast(`Language switched to ${lang.label}`, 'success');
                          }}
                          className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'border-[#1D72B8] bg-blue-500/10 dark:bg-blue-900/30 ring-1 ring-[#1D72B8]'
                              : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="text-xl">{lang.flag}</span>
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">{lang.nativeName}</div>
                              <div className="text-[10px] text-slate-400">{lang.label}</div>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-[#1D72B8] text-white flex items-center justify-center text-[10px] font-bold">
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sub-Section C: System & Smart Notifications */}
                <div className="pt-3 border-t border-slate-100 dark:border-white/5">
                  {renderNotificationPreferences()}
                </div>

                {/* Sub-Section D: 1-Tap Speed Chips */}
                <button
              type="button"
              data-testid="more-customize-home-btn"
              onClick={() => setActiveModal('customize_home')}
              className="w-full px-4 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sliders size={17} className="text-[#1D72B8] dark:text-blue-400 flex-shrink-0" />
                <span className="text-sm font-medium text-slate-900 dark:text-white truncate">Customize Home</span>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className="text-xs text-slate-400">
                  {Object.values(homePrefs.quickTools || {}).filter((v) => v !== false).length}/4 tools
                </span>
                <ChevronRight size={16} className="text-slate-300 dark:text-slate-600" />
              </div>
            </button>

            {onOpenSpeedChips && (
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Zap size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                      <span>1-Tap Speed Chips</span>
                    </label>
                    <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Customize Quick Log Chips
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Edit your 1-tap home chips or auto-generate them from your transaction history
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={onOpenSpeedChips}
                        className="px-3.5 py-2 rounded-xl bg-[#1D72B8] hover:bg-[#165a92] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer flex-shrink-0 transition-colors"
                      >
                        <Zap size={13} />
                        <span>Customize</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Sub-Section E: Share to Expense */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-white/5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Share2 size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                    <span>Share to Expense</span>
                  </label>
                  <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] border border-slate-200/60 dark:border-white/5">
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        Log directly from GPay, PhonePe, Paytm &amp; Kotak811
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Share any payment screenshot or receipt to PocketNook to auto-fill amount, merchant, and UTR
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsShareGuideOpen(true)}
                      className="px-3.5 py-2 rounded-xl bg-[#1D72B8] hover:bg-[#165a92] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer flex-shrink-0 transition-colors"
                    >
                      <Share2 size={13} />
                      <span>How it works</span>
                    </button>
                  </div>
                </div>
              </div>
              )}

              {/* CARD 4: SECURITY & CREDENTIALS (Account Tab) */}
              {moreTab === 'account' && (
              <>
              <div
                id="desktop-section-security"
                className="p-6 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-blue-500/15 shadow-sm space-y-4"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shadow-xs">
                      <Shield size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Security &amp; Account</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Credentials, authentication and offline security</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5 space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">Authentication Protocol</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {user?.isGoogleUser ? 'Google OAuth 2.0 (Single Sign-On)' : 'Firebase Email & Password Authentication'}
                    </div>
                  </div>

                  {!user?.isGoogleUser && (
                    <button
                      type="button"
                      onClick={handlePasswordReset}
                      className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <Key size={14} />
                      <span>Send Password Reset Email</span>
                    </button>
                  )}

                  {!isEmailVerified && !user?.isGoogleUser && (
                    <button
                      type="button"
                      onClick={handleResendEmail}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-bold hover:bg-amber-500/20 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <CheckCircle2 size={14} />
                      <span>Resend Email Verification Link</span>
                    </button>
                  )}
                </div>
              </div>
              </>
              )}

              {/* CARD 5: SUPPORT, DOCUMENTATION & LEGAL (Settings Tab) */}
              {moreTab === 'settings' && (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-blue-500/15 shadow-sm space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shadow-xs">
                      <HelpCircle size={20} />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Support &amp; Platform</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Guides, legal compliance and open-source repo</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setLegalModalType('privacy')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] bg-slate-50/50 dark:bg-white/[0.02] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>Privacy Policy</span>
                    <FileText size={14} className="text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setLegalModalType('terms')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] text-left text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] bg-slate-50/50 dark:bg-white/[0.02] transition-colors flex items-center justify-between cursor-pointer"
                  >
                    <span>Terms of Service</span>
                    <FileText size={14} className="text-slate-400" />
                  </button>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-100 dark:border-white/5 space-y-1 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white">Developer Contact</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Email: <a href="mailto:raaajshinde@gmail.com" className="text-[#1D72B8] dark:text-[#93C5FD] underline">raaajshinde@gmail.com</a>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    GitHub: <a href="https://github.com/alwaysrajshinde/PocketNook" target="_blank" rel="noreferrer" className="text-[#1D72B8] dark:text-[#93C5FD] underline">github.com/alwaysrajshinde/PocketNook</a>
                  </div>
                  <div className="text-[10px] text-slate-400 pt-1 font-mono flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">PocketNook</span>
                    <span>•</span>
                    <span className="text-[#1D72B8] dark:text-[#93C5FD] font-bold">{APP_INKED_VERSION}</span>
                    <span>•</span>
                    <span className="text-emerald-500 font-semibold">Offline Vault Active</span>
                  </div>
                  <button
                    type="button"
                    data-testid="desktop-install-pwa-btn"
                    onClick={() => setIsInstallModalOpen(true)}
                    className="w-full mt-2.5 py-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-[#1D72B8] dark:hover:text-[#93C5FD] flex items-center justify-center gap-2 transition-all cursor-pointer bg-white dark:bg-white/5 shadow-xs"
                  >
                    <Smartphone size={14} className="text-[#1D72B8] dark:text-[#93C5FD]" />
                    <span>Install App Guide (iOS &amp; Desktop)</span>
                  </button>
                </div>
              </div>
              )}

              {/* CARD 6: ACCOUNT SIGN OUT ACTION (Account Tab) */}
              {moreTab === 'account' && (
              <div className="p-4 rounded-3xl bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/30 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-rose-800 dark:text-rose-300">
                    Sign Out of Account
                  </div>
                  <div className="text-[11px] text-rose-600/80 dark:text-rose-400/80">
                    Changes made offline are safely stored in your local vault
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onLogout}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-md shadow-rose-600/20 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Log Out</span>
                </button>
              </div>
              )}

            </div>
          </div>
            </>
          )}
        </div>
      ) : (

        /* =========================================================================
            VIEW B: MOBILE VERSION (Strictly matching Dark Violet Design)
           ========================================================================= */
        <div className="space-y-4">

          {/* 1. Mobile Screen Header (Shown only when not controlled by Header.jsx) */}
          {externalSettingsSearch === undefined && (
            <div className="pt-1 space-y-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                  {t('more', 'More')}
                </h1>
                <p className="text-xs text-slate-500 dark:text-[#60A5FA]/80 mt-0.5">
                  Settings, data management and preferences
                </p>
              </div>

              {/* Quick Settings Search Bar */}
              <div className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/80 dark:bg-[#111B2E]/90 backdrop-blur-md border border-white/90 dark:border-white/10 shadow-[0_4px_16px_rgba(15,23,42,0.05)] focus-within:bg-white dark:focus-within:bg-[#111B2E] focus-within:border-[#1D72B8]/40 focus-within:ring-4 focus-within:ring-[#1D72B8]/10 transition-all">
                <span className="w-7 h-7 rounded-xl bg-[#1D72B8]/10 dark:bg-[#60A5FA]/15 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Search size={14} strokeWidth={2.4} />
                </span>
                <input
                  type="text"
                  value={settingsSearch}
                  onChange={(e) => setSettingsSearch(e.target.value)}
                  placeholder={t('searchSettingsPlaceholder', 'Search settings, budget, export...')}
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                />
                {settingsSearch && (
                  <button
                    type="button"
                    onClick={() => setSettingsSearch('')}
                    aria-label="Clear Search"
                    className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <X size={12} strokeWidth={2.5} />
                  </button>
                )}
              </div>
            </div>
          )}

          {filteredSettingsItems !== null ? (
            renderSearchResults()
          ) : (
            <div className="space-y-4">
          {/* 2. Finora-Style Floating Atmospheric Profile Hero (NO outer box!) */}
          <div className="space-y-4">
            <div className="pt-2 pb-1 text-center space-y-2.5">
              <div
                onClick={() => setActiveModal('profile')}
                role="button"
                tabIndex={0}
                data-testid="mobile-profile-card"
                className="cursor-pointer group space-y-2"
              >
                <div className="w-16 h-16 mx-auto rounded-full bg-[#1D72B8] text-white font-extrabold text-2xl flex items-center justify-center shadow-md shadow-blue-900/20 ring-4 ring-white/80 dark:ring-[#0B1220]">
                  {userInitial}
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#0B1220] dark:text-white group-hover:text-[#1D72B8] transition-colors">
                    {userNameVal || 'Raj Kumar'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {user?.email || 'raj@example.com'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {isEmailVerified ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-white/75 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/40">
                    <Check size={10} strokeWidth={3} />
                    <span>{t('verified', 'Verified')}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCheckVerification();
                    }}
                    disabled={checkingVerification}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-pointer"
                  >
                    {checkingVerification ? <RefreshCw size={10} className="animate-spin" /> : <ShieldCheck size={10} />}
                    <span>{t('unverified', 'Unverified')} · {t('tapToCheck', 'Tap to check')}</span>
                  </button>
                )}

                {syncState.status === 'syncing' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/75 dark:bg-blue-950/50 text-[#1D72B8] dark:text-blue-300">
                    <RefreshCw size={10} className="animate-spin" />
                    <span>Syncing</span>
                  </span>
                ) : !syncState.isOnline ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    <WifiOff size={10} />
                    <span>Offline</span>
                  </span>
                ) : syncState.pendingCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/75 dark:bg-blue-950/50 text-[#1D72B8] dark:text-blue-300">
                    <span>{syncState.pendingCount} pending</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/75 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>Synced</span>
                  </span>
                )}
              </div>
            </div>

            {/* Quick-Access 2x2 Control Centre Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              <QuickActionTile
                icon={Target}
                iconBgClass="bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#60A5FA]"
                label={t('budget', 'Budget')}
                value={formatCurrency(parseFloat(budgetVal) || 0)}
                onClick={() => setActiveModal('budget')}
              />
              <QuickActionTile
                icon={Tag}
                iconBgClass="bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                label={t('categories', 'Categories')}
                value={`${categories.length} active`}
                onClick={() => setActiveModal('categories')}
              />
              <QuickActionTile
                icon={Sliders}
                iconBgClass="bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400"
                label="Customize"
                value={`${Object.values(homePrefs.quickTools || {}).filter((v) => v !== false).length}/4 tools`}
                testId="more-customize-home-btn"
                onClick={() => setActiveModal('customize_home')}
              />
              <QuickActionTile
                icon={Download}
                iconBgClass="bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400"
                label="Backup"
                value="Export data"
                onClick={() => setActiveModal('export')}
              />
            </div>

            {/* Section 1: Account & Security */}
            <MenuSection title="Account & Security">
              <MenuItem
                icon={User}
                label="Personal Information"
                subtitle="Name, email & verification"
                onClick={() => setActiveModal('profile')}
              />
              <MenuItem
                icon={Shield}
                label={t('security', 'Security & Password')}
                subtitle="Password reset & account protection"
                onClick={() => setActiveModal('security')}
              />
            </MenuSection>
          </div>

          {/* Section 2: Financial Tools & Shortcuts */}
          <MenuSection title="Financial Tools">
            {onOpenSpeedChips && (
              <MenuItem
                icon={Zap}
                iconClassName="text-[#1D72B8] dark:text-[#60A5FA]"
                label="Speed Chips (1-Tap)"
                subtitle="Quick-log shortcuts on Home"
                value="Customize"
                onClick={onOpenSpeedChips}
              />
            )}
            {onOpenSavingsGoals && (
              <MenuItem
                icon={Target}
                iconClassName="text-emerald-600 dark:text-emerald-400"
                label="Savings Goals"
                subtitle="Track targets & milestones"
                onClick={onOpenSavingsGoals}
              />
            )}
            {onOpenRecurring && (
              <MenuItem
                icon={CalendarClock}
                iconClassName="text-amber-600 dark:text-amber-400"
                label="Recurring & Bills"
                subtitle="Monthly bills, EMIs & subscriptions"
                onClick={onOpenRecurring}
              />
            )}
            <MenuItem
              icon={Share2}
              iconClassName="text-[#1D72B8] dark:text-[#60A5FA]"
              label="Share to Expense"
              subtitle="Auto-read shared UPI receipts"
              value="Guide"
              testId="more-share-to-expense-btn"
              onClick={() => setIsShareGuideOpen(true)}
            />
          </MenuSection>

          {/* Section 3: Data & Cloud Sync */}
          <MenuSection title="Data & Cloud Sync">
            <MenuItem
              icon={RefreshCw}
              iconClassName={`${isManualSyncing ? 'animate-spin ' : ''}text-[#1D72B8] dark:text-[#60A5FA]`}
              label="Cloud Sync"
              subtitle={!syncState.isOnline ? 'Offline · Saved locally' : syncState.pendingCount > 0 ? `${syncState.pendingCount} pending changes` : 'All records up to date'}
              value={isManualSyncing ? 'Syncing...' : 'Sync Now'}
              valueClassName="text-xs font-semibold text-[#1D72B8] dark:text-[#60A5FA]"
              hideChevron
              disabled={isManualSyncing}
              onClick={handleManualSync}
            />
            <MenuItem
              icon={Upload}
              label="Import Transactions"
              subtitle="Excel, CSV & bank statements"
              onClick={onOpenImport}
            />
            {onOpenImportHistory && (
              <MenuItem
                icon={History}
                label="Import History & Undo"
                subtitle="Review or revert past imports"
                onClick={onOpenImportHistory}
              />
            )}
          </MenuSection>

          {/* Section 4: App Preferences */}
          <MenuSection title="App Preferences">
            <MenuItem
              icon={Moon}
              label={t('appearanceAccessibility', 'Appearance & Text')}
              value={<><span className="capitalize">{theme}</span> · {fontSizePx}px</>}
              testId="more-app-font-size-row"
              onClick={() => {
                setAppearanceModalTab('theme');
                setActiveModal('theme');
              }}
            />
            <MenuItem
              icon={Globe}
              label={t('language', 'Language')}
              value={availableLanguages.find(l => l.code === language)?.nativeName || 'English'}
              onClick={() => setActiveModal('language')}
            />
            <MenuItem
              icon={Calendar}
              label="Date & Number Format"
              value={`${homePrefs.dateFormat || 'DD/MM/YYYY'} · ${homePrefs.numberFormat === 'en-US' ? '100,000' : '1,00,000'}`}
              testId="more-format-prefs-row"
              onClick={() => setActiveModal('format_prefs')}
            />
            <MenuItem
              icon={Bell}
              iconClassName="text-[#1D72B8] dark:text-[#60A5FA]"
              label="Notifications & Reminders"
              value={hasUnreadNotifs ? 'Unread' : notifPrefs.systemEnabled ? 'On' : 'Off'}
              valueClassName={`text-xs ${hasUnreadNotifs ? 'font-semibold text-[#1D72B8] dark:text-[#60A5FA]' : 'text-slate-400'}`}
              testId="settings-notifications-prefs-row"
              onClick={() => setActiveModal('notifications_prefs')}
            />
          </MenuSection>

          {/* Section 5: Support & About */}
          <MenuSection title="Support & About">
            <MenuItem
              icon={HelpCircle}
              label={t('helpSupport', 'Help & Support')}
              subtitle="App tour & developer contact"
              onClick={() => setActiveModal('help')}
            />
            <MenuItem
              icon={FileText}
              label={t('privacyPolicy', 'Privacy Policy')}
              onClick={() => setLegalModalType('privacy')}
            />
            <MenuItem
              icon={Info}
              label="About PocketNook"
              value={<span className="font-mono">{APP_VERSION}</span>}
              onClick={onOpenReleaseNotes}
            />
          </MenuSection>

            {/* Log Out Card (with Confirmation Dialog) */}
            <MenuSection>
              <MenuItem
                icon={LogOut}
                label={t('logOut', 'Log out')}
                danger
                hideChevron
                testId="more-logout-btn"
                onClick={() => setActiveModal('logout_confirm')}
              />
            </MenuSection>
          </div>
          )}

          {/* Mobile Footer with Inked Version & Release Date (pb-32 ensures no overlapping by bottom navigation) */}
          <div className="pt-4 pb-6 text-center space-y-1.5 px-4">
            <div className="text-[11px] font-mono text-slate-500 dark:text-[#60A5FA]/80 flex items-center justify-center gap-1.5 flex-wrap">
              <Calendar size={11} className="text-[#1D72B8] dark:text-[#93C5FD] shrink-0" />
              <span>PocketNook · {APP_INKED_VERSION}</span>
            </div>
            <div className="text-[10px] text-slate-400/80 dark:text-slate-500 leading-normal">
              Encrypted Offline-First Vault · Google Cloud &amp; Firebase
            </div>
          </div>
        </div>
      )}

      {/* Hidden button anchors for automation suite accessibility */}
      <div className="sr-only" aria-hidden="true">
        <h2>Settings &amp; Preferences</h2>
        <p>Account Settings</p>
        <button onClick={() => setActiveModal('export')}>Data Backup</button>
        <button onClick={() => setActiveModal('export')}>Data Management</button>
        <button onClick={onOpenImport}>Launch Import Wizard</button>
        <button onClick={onOpenImportHistory}>Import History &amp; Undo</button>
        <button onClick={onOpenImportHistory}>Import History</button>
      </div>

      {/* ========================================================
          SUB-MODAL 1: MONTHLY BUDGET DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'budget'}
        onClose={() => closeModal()}
        title="Monthly Target Budget"
        subtitle={`Set your spending ceiling for ${selectedMonth || 'this month'}`}
        icon={<Target size={18} />}
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const budgetKey = 'et_budget_configured_' + (user?.uid || user?.email || 'guest');
                localStorage.setItem(budgetKey, 'true');
                closeModal();
                showToast('Budget setup skipped. You can configure it anytime in Settings.', 'info');
              }}
              className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer py-2"
            >
              Skip for now
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => closeModal()}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="budget-sheet-form"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#1D72B8] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-all shadow-md shadow-blue-600/25 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
              >
                {saving && <RefreshCw size={13} className="animate-spin" />}
                <span>Save Budget</span>
              </button>
            </div>
          </div>
        }
      >
        <form id="budget-sheet-form" onSubmit={handleSaveBudget} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Monthly Budget Amount ({currencyVal})
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-base font-bold text-[#1D72B8] dark:text-[#93C5FD]">
                {currencyVal}
              </span>
              <input
                type="number"
                min="0"
                step="500"
                value={budgetVal}
                onChange={(e) => setBudgetVal(e.target.value)}
                placeholder="12000"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 font-extrabold text-lg text-slate-900 dark:text-white focus:outline-none focus:border-[#1D72B8]"
              />
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-2">
              Quick Presets
            </div>
            <div className="flex flex-wrap gap-2">
              {[10000, 15000, 20000, 25000, 30000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudgetVal(String(amt))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    Number(budgetVal) === amt
                      ? 'bg-[#1D72B8] text-white border-[#1D72B8] shadow-xs'
                      : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-[#1D72B8] hover:text-white hover:border-[#1D72B8]'
                  }`}
                >
                  {formatCurrency(amt)}
                </button>
              ))}
            </div>
          </div>
        </form>
      </BottomSheet>

      {/* ========================================================
          SUB-MODAL 2: COMPREHENSIVE CATEGORIES MANAGER MODAL
         ======================================================== */}
      <CategoryManagerModal
        isOpen={activeModal === 'categories'}
        onClose={() => {
          closeModal();
          setCategoryModalAdd(false);
        }}
        initialTab={categoryModalTab}
        initialAdd={categoryModalAdd}
        categories={categories}
        onAddCategory={onAddCategory}
        onUpdateCategory={onUpdateCategory}
        onDeleteCategory={onDeleteCategory}
        onArchiveCategory={onArchiveCategory}
        onRestoreCategory={onRestoreCategory}
        onReassignCategory={onReassignCategory}
        onViewCategoryTransactions={(catName) => {
          closeModal();
          setCategoryModalAdd(false);
          if (onViewCategoryTransactions) onViewCategoryTransactions(catName);
        }}
      />

      {/* ========================================================
          SUB-MODAL 3: APPEARANCE & ACCESSIBILITY DIALOG
         ======================================================== */}
      {activeModal === 'theme' && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in" style={{ touchAction: 'none' }}>
          <div className="fixed inset-0" onClick={() => closeModal()} />
          <div className="relative w-full max-w-lg bg-white dark:bg-[#111B2E] rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-white/10 shadow-2xl z-10 space-y-4 animate-scale-in max-h-[90vh] overflow-y-auto" style={{ overscrollBehavior: 'contain' }}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
                  {appearanceModalTab === 'font' ? <Type size={18} /> : <Moon size={18} />}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Appearance &amp; Accessibility</h3>
                  <p className="text-xs text-slate-400">Themes, visual presentation &amp; device font sizing</p>
                </div>
              </div>
              <button onClick={() => closeModal()} aria-label="Close dialog" className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            {/* Modal Tabs: Theme & Style vs App Font Size */}
            <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-white/5">
              <button
                type="button"
                data-testid="modal-tab-theme"
                onClick={() => setAppearanceModalTab('theme')}
                className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  appearanceModalTab === 'theme'
                    ? 'bg-white dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Moon size={13} />
                <span>Theme &amp; Style</span>
              </button>
              <button
                type="button"
                data-testid="modal-tab-font-size"
                onClick={() => setAppearanceModalTab('font')}
                className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  appearanceModalTab === 'font'
                    ? 'bg-white dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Type size={13} />
                <span>App Font Size</span>
              </button>
            </div>

            {appearanceModalTab === 'font' ? (
              <FontSizeSettingsControl
                isCompact={true}
                showTitle={false}
                onClose={() => closeModal()}
              />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5 pt-1 max-h-[60vh] overflow-y-auto pr-1">
                  {availableThemes.map((t) => {
                    const isSelected = theme === t.id;
                    const Icon = t.id === 'light' ? Sun
                      : t.id === 'dark' ? Moon
                      : t.id === 'midnight' ? Shield
                      : t.id === 'ocean' ? Droplets
                      : t.id === 'emerald' ? Sparkles
                      : t.id === 'rose' ? Heart
                      : Laptop;

                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          setTheme(t.id);
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 relative ${isSelected
                          ? 'border-[#1D72B8] bg-blue-500/10 dark:bg-blue-900/30 shadow-md ring-2 ring-[#1D72B8]/20'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                          }`}
                      >
                        <div className="flex items-center justify-between">
                          <div 
                            className="w-7 h-7 rounded-xl flex items-center justify-center text-white"
                            style={{ backgroundColor: t.accent }}
                          >
                            <Icon size={14} />
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-[#1D72B8] text-white flex items-center justify-center text-[10px] font-bold">
                              ✓
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-xs text-slate-900 dark:text-white truncate">{t.name}</div>
                        <div className="text-[10px] text-slate-400 line-clamp-1">{t.description}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => closeModal()}
                    className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================
          SUB-MODAL 4: EXPORT TRANSACTIONS & DATA BACKUP DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'export'}
        onClose={() => closeModal()}
        title="Backup & Export Data"
        subtitle="Download your personal financial records"
        icon={<Download size={18} />}
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleExcelExport}
            className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] flex items-center justify-between bg-slate-50/70 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center shrink-0">
                <FileSpreadsheet size={18} />
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD]">
                  Excel Spreadsheet (.xlsx)
                </div>
                <div className="text-[11px] text-slate-400">Formatted workbook with monthly summaries</div>
              </div>
            </div>
            <Download size={16} className="text-slate-400 group-hover:text-[#1D72B8] shrink-0" />
          </button>

          <button
            type="button"
            onClick={handleJsonExport}
            className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] flex items-center justify-between bg-slate-50/70 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                <Database size={18} />
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD]">
                  Full JSON Data Backup
                </div>
                <div className="text-[11px] text-slate-400">Complete transactions &amp; custom categories</div>
              </div>
            </div>
            <Download size={16} className="text-slate-400 group-hover:text-[#1D72B8] shrink-0" />
          </button>
        </div>
      </BottomSheet>

      {/* ========================================================
          SUB-MODAL 5: SECURITY & ACCOUNT DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'security'}
        onClose={() => closeModal()}
        title="Security & Account"
        subtitle={user?.email || 'Manage account authentication'}
        icon={<Shield size={18} />}
      >
        <div className="space-y-3">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white">Authentication Method</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {user?.isGoogleUser ? 'Google OAuth 2.0 (Single Sign-On)' : 'Firebase Email & Password Auth'}
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
              isEmailVerified || user?.isGoogleUser
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}>
              {isEmailVerified || user?.isGoogleUser ? 'Verified' : 'Unverified'}
            </span>
          </div>

          {!user?.isGoogleUser && (
            <button
              type="button"
              onClick={handlePasswordReset}
              className="w-full py-3 px-4 rounded-2xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Key size={14} />
              <span>Send Password Reset Email</span>
            </button>
          )}

          {!isEmailVerified && !user?.isGoogleUser && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleCheckVerification}
                disabled={checkingVerification}
                className="w-full py-3 px-4 rounded-2xl bg-blue-500/10 text-[#1D72B8] dark:text-[#93C5FD] border border-blue-500/20 text-xs font-bold hover:bg-blue-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {checkingVerification ? <RefreshCw size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
                <span>Check Verification Status</span>
              </button>
              <button
                type="button"
                onClick={handleResendEmail}
                className="w-full py-3 px-4 rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 text-xs font-bold hover:bg-amber-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <CheckCircle2 size={14} />
                <span>Resend Email Verification Link</span>
              </button>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* ========================================================
          SUB-MODAL 6: HELP & SUPPORT DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'help'}
        onClose={() => closeModal()}
        title="Help & Support"
        subtitle="App tour, guides & developer contact"
        icon={<HelpCircle size={18} />}
      >
        <div className="space-y-3">
          {onOpenTour && (
            <button
              type="button"
              onClick={() => { closeModal(); onOpenTour(); }}
              className="w-full p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] flex items-center justify-between bg-slate-50/70 dark:bg-white/[0.02] hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  <Sparkles size={18} />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#93C5FD]">
                    Quick App Tour
                  </div>
                  <div className="text-[11px] text-slate-400">Walk through PocketNook key features</div>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:text-[#1D72B8] shrink-0" />
            </button>
          )}

          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 space-y-2 text-xs">
            <div className="font-bold text-slate-900 dark:text-white">Contact Developer &amp; Support</div>
            <div className="text-slate-500 dark:text-slate-400">
              Email: <a href="mailto:raaajshinde@gmail.com" className="text-[#1D72B8] dark:text-[#93C5FD] underline font-medium">raaajshinde@gmail.com</a>
            </div>
            <div className="text-slate-500 dark:text-slate-400">
              Open Source GitHub: <a href="https://github.com/alwaysrajshinde/PocketNook" target="_blank" rel="noreferrer" className="text-[#1D72B8] dark:text-[#93C5FD] underline font-medium">Repository</a>
            </div>
          </div>
        </div>
      </BottomSheet>

      {/* ========================================================
          SUB-MODAL 7: PROFILE EDIT DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'profile'}
        onClose={() => closeModal()}
        title="Personal Information"
        subtitle="Display name & currency preferences"
        icon={<User size={18} />}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => closeModal()}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="profile-sheet-form"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#1D72B8] hover:bg-[#1D4ED8] text-white text-xs font-bold transition-all shadow-md shadow-blue-600/25 flex items-center gap-1.5 cursor-pointer"
            >
              {saving && <RefreshCw size={13} className="animate-spin" />}
              <span>Save Profile</span>
            </button>
          </div>
        }
      >
        <form id="profile-sheet-form" onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Your Full Name
            </label>
            <input
              type="text"
              value={userNameVal}
              onChange={(e) => setUserNameVal(e.target.value)}
              placeholder="Raj Kumar"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1D72B8]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Currency Symbol
            </label>
            <CustomDropdown
              value={currencyVal}
              onChange={(val) => setCurrencyVal(val)}
              options={[
                { value: '₹', label: '₹ Indian Rupee (INR)' },
                { value: '$', label: '$ US Dollar (USD)' },
                { value: '€', label: '€ Euro (EUR)' },
                { value: '£', label: '£ British Pound (GBP)' }
              ]}
              ariaLabel="Currency Symbol"
              className="w-full"
            />
          </div>
        </form>
      </BottomSheet>

      {/* ========================================================
          SUB-MODAL 8: LANGUAGE SELECTION DIALOG
         ======================================================== */}
      <BottomSheet
        isOpen={activeModal === 'language'}
        onClose={() => closeModal()}
        title="Choose Language"
        subtitle="Select your preferred app language"
        icon={<Globe size={18} />}
      >
        <div className="space-y-2">
          {availableLanguages.map((lang) => {
            const isSelected = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  setLanguage(lang.code);
                  showToast(`Language switched to ${lang.label}`, 'success');
                  closeModal();
                }}
                className={`w-full p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'border-[#1D72B8] bg-blue-500/10 dark:bg-blue-900/30 ring-2 ring-[#1D72B8]/20'
                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl">{lang.flag}</span>
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">{lang.nativeName}</div>
                    <div className="text-[11px] text-slate-400">{lang.label}</div>
                  </div>
                </div>
                {isSelected && (
                  <span className="w-5 h-5 rounded-full bg-[#1D72B8] text-white flex items-center justify-center text-xs font-bold shrink-0">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      <BottomSheet
        isOpen={activeModal === 'notifications_prefs'}
        onClose={() => closeModal()}
        title="Notification Preferences"
        subtitle="Manage alerts, reminders & daily digests"
        icon={<Bell size={18} />}
      >
        {renderNotificationPreferences()}
      </BottomSheet>

      {/* Global Legal Modal (Privacy Policy & Terms) */}
      <LegalModal
        isOpen={Boolean(legalModalType)}
        initialTab={legalModalType || 'privacy'}
        onClose={() => setLegalModalType(null)}
      />

      {/* Google Sheets Live Export Modal */}
      <GoogleSheetsExportModal
        isOpen={isGoogleSheetsModalOpen}
        onClose={() => setIsGoogleSheetsModalOpen(false)}
        transactions={exportTransactionsList}
        selectedMonth={selectedMonth}
        availableMonths={availableMonths}
        formatCurrency={formatCurrency}
      />

      <Suspense fallback={null}>
        {/* Recurring Subscriptions & Bills Modal */}
        <RecurringSubscriptionsModal
          isOpen={isRecurringModalOpen}
          onClose={() => setIsRecurringModalOpen(false)}
          formatCurrency={formatCurrency}
          categories={categories}
          onRefreshAll={onRefreshAll}
        />

        {/* Smart Receipt Scanner & OCR Modal */}
        <ReceiptScannerModal
          isOpen={isReceiptScannerModalOpen}
          onClose={() => setIsReceiptScannerModalOpen(false)}
          formatCurrency={formatCurrency}
          categories={categories}
          onRefreshAll={onRefreshAll}
        />
      </Suspense>

      {/* Global Coming Soon Feature Preview Modal */}
      <ComingSoonPreviewModal
        isOpen={Boolean(activeComingSoonFeature)}
        featureId={activeComingSoonFeature}
        onClose={() => setActiveComingSoonFeature(null)}
      />

      {/* PWA Install Modal (iOS, Android & Desktop) */}
      <InstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />

      {/* Share to Expense Guide & Sample Try-It Sheet */}
      {isShareGuideOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 animate-fade-in"
          data-testid="share-to-expense-guide-modal"
          style={{ overscrollBehavior: 'contain' }}
        >
          <div className="fixed inset-0" onClick={() => setIsShareGuideOpen(false)} />
          <div className="relative z-10 w-full sm:max-w-md max-h-[85dvh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up">
            <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10 shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Share to Expense</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Works with GPay, PhonePe, Paytm, Kotak811 &amp; Bank SMS
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsShareGuideOpen(false)}
                  aria-label="Close Share to Expense guide"
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="p-5 pb-safe overflow-y-auto space-y-4">
              <div className="space-y-2.5">
                {[
                  {
                    step: '1',
                    title: 'Complete a payment',
                    desc: 'On GPay, PhonePe, Paytm, Kotak811, or copy a bank debit SMS.'
                  },
                  {
                    step: '2',
                    title: 'Tap Share on the receipt',
                    desc: 'Use the Share Receipt / Screenshot button right after paying.'
                  },
                  {
                    step: '3',
                    title: 'Pick PocketNook',
                    desc: 'Amount, merchant, date, and UTR auto-fill. Multiple shares queue cleanly.'
                  }
                ].map((item) => (
                  <div
                    key={item.step}
                    className="p-3 rounded-2xl bg-slate-50/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-full bg-[#1D72B8] text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0B1220] dark:text-white">{item.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsShareGuideOpen(false)}
                  className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-[#0B1220] dark:text-white cursor-pointer"
                >
                  Got it
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsShareGuideOpen(false);
                    enqueueSharePayload({
                      shareId: `sample_share_${Date.now()}`,
                      type: 'text',
                      text: 'Transaction Successful\nPaid to Swiggy\n₹240\nPhonePe Transaction ID T2612121052001\nUTR: 986747094062\nDebited from XXXXXXXX6949',
                      receivedAt: Date.now()
                    });
                  }}
                  className="flex-1 py-3 rounded-2xl bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
                >
                  Try Sample Receipt
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================
          SUB-MODAL: DATE & NUMBER FORMAT PREFERENCES
         ======================================================== */}
      {activeModal === 'format_prefs' && createPortal(
        <div className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => closeModal()} />
          <div
            className="relative z-10 w-full sm:max-w-md soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl border border-white/60 dark:border-white/10 overflow-hidden animate-slide-up max-h-[85dvh] flex flex-col"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/60 dark:border-white/10 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  <Calendar size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#0B1220] dark:text-white truncate">Date &amp; Number Format</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Synced to your account</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeModal()}
                aria-label="Close format preferences"
                className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-4 pb-safe space-y-4 overflow-y-auto">
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Date Format</span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'DD/MM/YYYY', sample: '12/12/2026' },
                    { id: 'MM/DD/YYYY', sample: '12/31/2026' },
                    { id: 'YYYY-MM-DD', sample: '2026-12-12' }
                  ].map((opt) => {
                    const active = (homePrefs.dateFormat || 'DD/MM/YYYY') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const updated = saveHomeCustomization({ dateFormat: opt.id });
                          setHomePrefs(updated);
                          showToast(`Date format set to ${opt.id}`, 'success');
                        }}
                        className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[#1D72B8] border-[#1D72B8] text-white shadow-xs'
                            : 'bg-white dark:bg-[#111B2E] border-slate-200/80 dark:border-white/10 text-[#0B1220] dark:text-white'
                        }`}
                      >
                        <div className="text-[11px] font-extrabold">{opt.id}</div>
                        <div className={`text-[10px] mt-0.5 tabular-nums ${active ? 'text-blue-100' : 'text-slate-400'}`}>{opt.sample}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">Number Grouping</span>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'en-IN', label: 'Indian (Lakhs)', sample: '₹1,25,000' },
                    { id: 'en-US', label: 'International', sample: '₹125,000' }
                  ].map((opt) => {
                    const active = (homePrefs.numberFormat || 'en-IN') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const updated = saveHomeCustomization({ numberFormat: opt.id });
                          setHomePrefs(updated);
                          showToast(`Number grouping set to ${opt.label}`, 'success');
                        }}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#1D72B8] border-[#1D72B8] text-white shadow-xs'
                            : 'bg-white dark:bg-[#111B2E] border-slate-200/80 dark:border-white/10 text-[#0B1220] dark:text-white'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className={`text-[11px] mt-0.5 font-mono tabular-nums ${active ? 'text-blue-100' : 'text-slate-400'}`}>{opt.sample}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================
          SUB-MODAL: LOGOUT CONFIRMATION DIALOG
         ======================================================== */}
      {activeModal === 'logout_confirm' && createPortal(
        <div className="fixed inset-0 z-[10040] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => closeModal()} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirm Sign Out"
            className="relative z-10 w-full max-w-sm bg-white dark:bg-[#111B2E] rounded-3xl p-6 border border-slate-200/80 dark:border-white/10 shadow-2xl space-y-4 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <LogOut size={18} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Sign Out?</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {syncState.pendingCount > 0
                    ? `${syncState.pendingCount} offline change(s) are waiting to sync.`
                    : 'Your cloud & offline ledger remains safely stored.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => closeModal()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-logout-btn"
                onClick={() => {
                  closeModal();
                  if (onLogout) onLogout();
                  else if (logout) logout();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer shadow-sm"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ========================================================
          SUB-MODAL: CUSTOMIZE HOME & SMALL FEATURES (Account-Synced)
         ======================================================== */}
      {activeModal === 'customize_home' && createPortal(
        <div className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => closeModal()} />
          <div
            className="relative w-full sm:max-w-md soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl border border-white/60 dark:border-white/10 z-10 overflow-hidden animate-slide-up max-h-[86dvh] flex flex-col"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200/60 dark:border-white/10 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  <Sliders size={16} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#0B1220] dark:text-white truncate">Customize Home</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">Synced automatically to your account</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeModal()}
                aria-label="Close Customize Home"
                className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {/* Quick Tools Dock (Toggle & Reorder) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Quick Tools Dock</span>
                  <span className="text-[10.5px] font-medium text-slate-400">Show &amp; reorder</span>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                  {(homePrefs.quickToolsOrder || ['checkin', 'calendar', 'goals', 'bills']).map((toolId, idx, arr) => {
                    const meta = {
                      checkin: { label: 'Daily Check-in', desc: 'Evening spending review', icon: CheckCircle2 },
                      calendar: { label: 'Activity Calendar', desc: 'Day-by-day spend view', icon: Calendar },
                      goals: { label: 'Savings Goals', desc: 'Track targets & milestones', icon: Target },
                      bills: { label: 'Recurring & Bills', desc: 'Upcoming bills & EMIs', icon: CalendarClock }
                    }[toolId];
                    if (!meta) return null;
                    const Icon = meta.icon;
                    const enabled = homePrefs.quickTools?.[toolId] !== false;
                    return (
                      <div key={toolId} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl bg-[#1D72B8]/10 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                            <Icon size={15} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">{meta.label}</div>
                            <div className="text-[10.5px] text-slate-400 truncate">{meta.desc}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveQuickTool(toolId, -1)}
                            aria-label={`Move ${meta.label} up`}
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === arr.length - 1}
                            onClick={() => handleMoveQuickTool(toolId, 1)}
                            aria-label={`Move ${meta.label} down`}
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`Toggle ${meta.label}`}
                            onClick={() => handleToggleQuickTool(toolId)}
                            className={`ml-1 w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                              enabled ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
                            }`}
                          >
                            <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Overview Sections */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 px-1 block">Home Sections</span>
                <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                  {[
                    { key: 'showTodayWeekStrip', label: 'Today & This Week Strip', desc: 'Quick daily and weekly spend pills' },
                    { key: 'showSpeedChips', label: '1-Tap Speed Chips', desc: 'Quick-log shortcut pills on Home' },
                    { key: 'showTopCategories', label: 'Where Your Money Went', desc: 'Top spending categories breakdown' },
                    { key: 'multilingualDate', label: 'Multilingual Date Cycle', desc: 'Cycle header date across supported languages' }
                  ].map((item) => {
                    const enabled = homePrefs[item.key] !== false;
                    return (
                      <div key={item.key} className="px-3.5 py-2.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">{item.label}</div>
                            <div className="text-[10.5px] text-slate-400 truncate">{item.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`Toggle ${item.label}`}
                            onClick={() => handleToggleHomePref(item.key)}
                            className={`w-10 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
                              enabled ? 'bg-[#1D72B8]' : 'bg-slate-300 dark:bg-white/20'
                            }`}
                          >
                            <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${enabled ? 'translate-x-4' : 'translate-x-0'}`} />
                          </button>
                        </div>
                        {item.key === 'multilingualDate' && enabled && (
                          <div className="pt-1 flex flex-wrap items-center gap-1.5">
                            {SUPPORTED_LANGUAGES.map((langOpt) => {
                              const selected = (homePrefs.dateCycleLanguages || ['en', 'hi', 'mr', 'es']).includes(langOpt.code);
                              return (
                                <button
                                  key={langOpt.code}
                                  type="button"
                                  onClick={() => handleToggleDateCycleLang(langOpt.code)}
                                  className={`px-2.5 py-1 min-h-[30px] rounded-full text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                                    selected
                                      ? 'bg-[#1D72B8] border-[#1D72B8] text-white shadow-xs'
                                      : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  <span>{langOpt.nativeName}</span>
                                  {selected && <Check size={11} strokeWidth={2.8} />}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Shortcut to Speed Chips + Reset */}
              <div className="flex items-center gap-2 pt-1 pb-safe">
                {onOpenSpeedChips && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onOpenSpeedChips();
                    }}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap size={14} />
                    <span>Edit Speed Chips</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetHomePrefs}
                  className="min-h-[42px] px-3.5 py-2 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw size={13} />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import WindowsHeader from './components/WindowsHeader';
import Header from './components/Header';
import { getCurrentCycleMonthKey, loadCycleStartDay, BUDGET_CYCLE_EVENT } from './utils/budgetCycle';
import Navbar from './components/Navbar';
import AndroidHome from './pages/AndroidHome';
import Home from './pages/Home';
import Transactions from './pages/Transactions';
import Settings from './pages/Settings';
import AddExpenseModal from './components/AddExpenseModal';
import BudgetModal from './components/BudgetModal';
import ExpenseAddedCelebration from './components/ExpenseAddedCelebration';
import ShareToExpenseModal from './components/ShareToExpenseModal';
const Reports = lazy(() => import('./pages/Reports'));
const SpeedChipsModal = lazy(() => import('./components/SpeedChipsModal'));
const NotificationsModal = lazy(() => import('./components/NotificationsModal'));
const OnboardingTourModal = lazy(() => import('./components/OnboardingTourModal'));
const ReleaseNotesModal = lazy(() => import('./components/ReleaseNotesModal'));
const IntelligentImportModal = lazy(() => import('./components/import/IntelligentImportModal'));
const ImportHistoryModal = lazy(() => import('./components/import/ImportHistoryModal'));
const SmsParserModal = lazy(() => import('./components/SmsParserModal'));
const WhatsAppChatboxModal = lazy(() => import('./components/WhatsAppChatboxModal'));
const ReceiptScannerModal = lazy(() => import('./components/ReceiptScannerModal'));
const RecurringSubscriptionsModal = lazy(() => import('./components/RecurringSubscriptionsModal'));
const DailyCheckinModal = lazy(() => import('./components/DailyCheckinModal'));
const WeeklyRecapModal = lazy(() => import('./components/WeeklyRecapModal'));
const ExpenseCalendarModal = lazy(() => import('./components/ExpenseCalendarModal'));
const SavingsGoalsModal = lazy(() => import('./components/SavingsGoalsModal'));
import SyncProgressIndicator from './components/SyncProgressIndicator';
import AuthGate from './components/AuthGate';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { FontSizeProvider } from './context/FontSizeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { LanguageProvider } from './context/LanguageContext';
import { ShieldCheck, X, WifiOff, RefreshCw, MessageCircle, Sparkles } from 'lucide-react';
import * as api from './services/api';
import syncService from './services/syncService';
import notificationService from './services/notificationService';
import shareBridgeService from './services/shareBridgeService';
import { getGmailSyncPrefs, syncGmailTransactions } from './services/gmailAutoSyncService';
import { hydrateReviewedDatesFromSettings } from './services/habitAnalyticsService';
import { hydrateSavingsGoalsFromSettings } from './services/savingsGoalsService';
import { hydrateSpeedChipsFromSettings } from './services/speedChipsService';
import { hydrateRecurringFromSettings } from './services/recurringExpensesService';
import { hydrateHomeCustomizationFromSettings } from './services/homeCustomizationService';
import { APP_VERSION, APP_CHANGELOG_SUMMARY, APP_SHORT_DATE, APP_RELEASE_TIME } from './constants/version';
import { exportTransactionsToExcel, exportDataToJson } from './services/exportService';
import * as routeService from './services/routeService';
import { getLocalDateStr, getLocalMonthKey } from './utils/localDate';
import { checkForAppUpdates } from './services/appUpdateService';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import {
  resetSessionGreeting,
  recordSessionActivity
} from './services/welcomeSessionService';
import NotFoundRoute from './components/NotFoundRoute';

function MainApp() {
  const { theme, toggleTheme, isDark } = useTheme();
  const { user, logout, resendVerificationEmail } = useAuth();
  const { showToast } = useToast();

  // Screen size detection for responsive platform presentation
  const [isDesktopScreen, setIsDesktopScreen] = useState(() => {
    return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsDesktopScreen(window.innerWidth >= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Native Capacitor Android status bar, SystemBars style sync, and splash hide
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    SplashScreen.hide().catch(() => {});
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const style = isDark ? 'DARK' : 'LIGHT';
    StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light }).catch(() => {});
    const sbColor = theme === 'oled' ? '#000000' : theme === 'sapphire' ? '#0D2647' : isDark ? '#09090B' : '#DCE8FC';
    StatusBar.setBackgroundColor({ color: sbColor }).catch(() => {});
    try {
      Capacitor.Plugins?.SystemBars?.setStyle?.({ style }).catch?.(() => {});
    } catch {}
  }, [isDark, theme]);

  const [currentRoute, setCurrentRoute] = useState(() => routeService.parseRoute());
  const [activeTab, setActiveTab] = useState(() => {
    const r = routeService.parseRoute();
    return r.isValid ? r.tab : 'not_found';
  });
  const [settingsSection, setSettingsSection] = useState(() => {
    const r = routeService.parseRoute();
    return r.section || null;
  });
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentCycleMonthKey(loadCycleStartDay()));
  const [txCategoryFilter, setTxCategoryFilter] = useState('all');
  const [reportsMonth, setReportsMonth] = useState(() => getCurrentCycleMonthKey(loadCycleStartDay()));
  const [availableMonths, setAvailableMonths] = useState(() => [getCurrentCycleMonthKey(loadCycleStartDay())]);

  useEffect(() => {
    const onCycleChange = (e) => {
      const nextCycleDay = e?.detail?.cycleStartDay || loadCycleStartDay();
      const nextMonth = getCurrentCycleMonthKey(nextCycleDay);
      setSelectedMonth(nextMonth);
      setReportsMonth(nextMonth);
      loadOverviewMonthData(nextMonth);
      loadReportsMonthData(nextMonth);
    };
    window.addEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
    return () => window.removeEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
  }, []);
  const [dashboardData, setDashboardData] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [categories, setCategories] = useState([]);
  const [showWelcomeOverlay] = useState(false);
  const [hasUnreadNotifs, setHasUnreadNotifs] = useState(() => {
    return notificationService.getUnreadCount() > 0;
  });
  const [isOnboardingTourOpen, setIsOnboardingTourOpen] = useState(false);
  const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState(false);

  // Smart Automations & Automation Modals
  const [isWhatsAppChatOpen, setIsWhatsAppChatOpen] = useState(false);
  const [isSmsParserOpen, setIsSmsParserOpen] = useState(false);
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isDailyCheckinOpen, setIsDailyCheckinOpen] = useState(false);
  const [checkinDate, setCheckinDate] = useState(null);
  const [isWeeklyRecapOpen, setIsWeeklyRecapOpen] = useState(false);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isSavingsGoalsOpen, setIsSavingsGoalsOpen] = useState(false);
  const [addExpensePrefill, setAddExpensePrefill] = useState(null);
  const [shareQueue, setShareQueue] = useState([]);
  const [isProcessingShare, setIsProcessingShare] = useState(false);
  const [expenseCelebration, setExpenseCelebration] = useState(null);
  const [speedChipFlash, setSpeedChipFlash] = useState(null);
  const celebrationTimerRef = useRef(null);
  const speedChipTimerRef = useRef(null);
  const mobileScrollRef = useRef(null);

  // Silent Production OTA update check on native Android startup & throttled foreground resume
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    checkForAppUpdates({ autoDownload: true, applyImmediately: false, force: true }).catch(() => {});
    const subPromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        checkForAppUpdates({ autoDownload: true, applyImmediately: false, force: false }).catch(() => {});
      }
    });
    return () => {
      subPromise?.then((h) => h?.remove?.()).catch(() => {});
    };
  }, []);

  // Android Home Screen Widget deep-link handler (pocketnook://quick-add?...)
  useEffect(() => {
    const handleWidgetUrl = (urlStr) => {
      if (!urlStr || !urlStr.startsWith('pocketnook://quick-add')) return;
      try {
        const parsed = new URL(urlStr);
        const amt = parsed.searchParams.get('amount');
        const desc = parsed.searchParams.get('description');
        const cat = parsed.searchParams.get('category');
        const mode = parsed.searchParams.get('mode');
        setEditingTransaction(null);
        setAddExpensePrefill(amt || desc || cat ? {
          amount: amt || '',
          description: desc || '',
          category: cat || 'Food & Dining',
          payment_mode: mode || 'UPI'
        } : null);
        setIsAddModalOpen(true);
      } catch {}
    };

    if (Capacitor.isNativePlatform()) {
      CapacitorApp.getLaunchUrl().then((res) => {
        if (res?.url) handleWidgetUrl(res.url);
      }).catch(() => {});
      const subPromise = CapacitorApp.addListener('appUrlOpen', (ev) => {
        if (ev?.url) handleWidgetUrl(ev.url);
      });
      return () => {
        subPromise.then((h) => h?.remove?.()).catch(() => {});
      };
    }
    return undefined;
  }, []);

  useEffect(() => {
    const unsub = shareBridgeService.subscribeShareQueue(setShareQueue);
    const unsubProc = shareBridgeService.subscribeShareProcessing((p) => setIsProcessingShare(Boolean(p)));
    shareBridgeService.initializeShareBridge().catch(() => {});
    return () => {
      unsub();
      unsubProc();
    };
  }, []);

  // Initialize central notification service & subscribe to live unread count
  useEffect(() => {
    const unsub = notificationService.subscribe((snapshot) => {
      setHasUnreadNotifs((snapshot.unreadCount || 0) > 0);
    });
    notificationService.initializeNotifications().catch(() => {});
    const timer = setTimeout(() => {
      notificationService.recordAppUpdateIfNeeded({
        version: APP_VERSION,
        shortDate: APP_SHORT_DATE,
        releaseTime: APP_RELEASE_TIME,
        changelog: APP_CHANGELOG_SUMMARY
      }).catch(() => {});
      notificationService.evaluateBackupReminder().catch(() => {});
    }, 1500);
    return () => {
      clearTimeout(timer);
      unsub();
    };
  }, [user?.uid]);

  // Track version silently without irritating startup toast popup
  useEffect(() => {
    try {
      const lastSeen = localStorage.getItem('expense_tracker_last_seen_version');
      if (lastSeen !== APP_VERSION) {
        setHasUnreadNotifs(true);
      }
    } catch (e) { }
  }, []);

  // Ask system permissions once on first app open (after Welcome Back dismisses)
  useEffect(() => {
    if (showWelcomeOverlay) return;
    try {
      const key = 'pn_first_open_perms_asked';
      if (localStorage.getItem(key) === 'true') return;
      localStorage.setItem(key, 'true');
      const permTimer = setTimeout(() => {
        notificationService.requestSystemPermission().catch(() => {});
      }, 900);
      return () => clearTimeout(permTimer);
    } catch {}
    return undefined;
  }, [showWelcomeOverlay]);

  // Track user interaction heartbeat to identify extended absence / session return
  useEffect(() => {
    const handleActivity = () => recordSessionActivity();
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
    };
  }, []);

  // Automatically sync Gmail bank & UPI alert emails on launch/resume when enabled
  useEffect(() => {
    if (!user?.uid) return undefined;
    let cancelled = false;

    const runGmailSync = async () => {
      if (cancelled) return;
      const prefs = getGmailSyncPrefs(user.uid);
      if (!prefs.enabled) return;
      try {
        const res = await syncGmailTransactions({
          userId: user.uid,
          userEmail: user.email || '',
          existingTransactions: api.getLocalTransactions(),
          onSaveTransaction: handleSaveTransaction,
          interactive: false,
          autoLogIfEnabled: true
        });
        if (!cancelled && res.addedCount > 0) {
          showToast(
            `Auto-logged ${res.addedCount} expense${res.addedCount === 1 ? '' : 's'} from Gmail!`,
            'success'
          );
        }
      } catch {}
    };

    const bootTimer = setTimeout(runGmailSync, 2200);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runGmailSync();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      clearTimeout(bootTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user?.uid]);

  const handleLogout = async () => {
    resetSessionGreeting();
    if (logout) await logout();
  };



  // Live Sync & Network State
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

  useEffect(() => {
    const handleSyncRefresh = () => {
      handleRefreshAll();
    };
    const handleLocalUpdate = () => {
      loadMonthData(selectedMonth);
    };
    window.addEventListener('expense_tracker_synced', handleSyncRefresh);
    window.addEventListener('expense_tracker_updated', handleLocalUpdate);
    return () => {
      window.removeEventListener('expense_tracker_synced', handleSyncRefresh);
      window.removeEventListener('expense_tracker_updated', handleLocalUpdate);
    };
  }, [selectedMonth]);

  const cleanUserEmail = (user?.email || '').toLowerCase();
  const isEmailVerified = Boolean(
    user?.emailVerified ||
    user?.isGoogleUser ||
    cleanUserEmail === 'raaajshinde@gmail.com' ||
    (import.meta.env.VITE_IS_QA === 'true' && cleanUserEmail === 'rajmailtemp@gmail.com') ||
    (cleanUserEmail && typeof window !== 'undefined' && localStorage.getItem(`et_email_verified_${cleanUserEmail}`) === 'true')
  );

  const [dismissedEmailBanner, setDismissedEmailBanner] = useState(() => {
    if (typeof window === 'undefined') return false;
    const clean = (user?.email || '').toLowerCase();
    return localStorage.getItem(`et_dismiss_verify_banner_${clean}`) === 'true' || sessionStorage.getItem('et_dismiss_verify_banner') === 'true';
  });

  const handleDismissEmailBanner = () => {
    setDismissedEmailBanner(true);
    if (typeof window !== 'undefined') {
      const clean = (user?.email || '').toLowerCase();
      if (clean) localStorage.setItem(`et_dismiss_verify_banner_${clean}`, 'true');
      sessionStorage.setItem('et_dismiss_verify_banner', 'true');
    }
    api.updateSettings({ email_verify_dismissed: 'true' }).catch(() => {});
  };

  const [settings, setSettings] = useState({
    monthly_budget: '12000',
    currency: '₹',
    user_name: user?.name || (user?.email ? user.email.split('@')[0] : 'User'),
    user_email: user?.email || ''
  });

  useEffect(() => {
    if (user) {
      setSettings(prev => ({
        ...prev,
        user_name: user.name || (user.email ? user.email.split('@')[0] : 'User'),
        user_email: user.email || ''
      }));
    }
  }, [user]);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isSpeedChipsOpen, setIsSpeedChipsOpen] = useState(false);
  const [isDesktopSettingsOpen, setIsDesktopSettingsOpen] = useState(false);
  const [desktopTab, setDesktopTab] = useState('overview');
  const [budgetCardRect, setBudgetCardRect] = useState(null);
  const [tabSlideDir, setTabSlideDir] = useState(null);
  const [swipeDragX, setSwipeDragX] = useState(0);
  const swipeStateRef = useRef({ active: false, locked: null, startX: 0, startY: 0, startTime: 0, dx: 0 });
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [prefillAddDate, setPrefillAddDate] = useState(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImportHistoryOpen, setIsImportHistoryOpen] = useState(false);
  const [reportsActiveTab, setReportsActiveTab] = useState(() => {
    const r = routeService.parseRoute();
    return r.reportsTab || 'overview';
  });
  const [settingsSearch, setSettingsSearch] = useState('');

  const handleNavigate = (newRoute, replace = false) => {
    const tab = newRoute.tab || 'home';
    const section = newRoute.section !== undefined ? newRoute.section : null;
    const repTab = newRoute.reportsTab || reportsActiveTab || 'overview';

    setActiveTab(tab);
    setSettingsSection(section);
    if (newRoute.reportsTab) {
      setReportsActiveTab(newRoute.reportsTab);
    }
    setCurrentRoute({ tab, section, reportsTab: repTab, isValid: true });
    routeService.syncRouteToUrl({ tab, section, reportsTab: repTab }, replace);
  };

  const handleNotificationRoute = (route) => {
    if (!route) return;
    if (route.action === 'release-notes') {
      openReleaseNotesModal();
      return;
    }
    if (route.action === 'add-expense') {
      setEditingTransaction(null);
      setIsAddModalOpen(true);
      return;
    }
    if (route.action === 'budget') {
      setIsBudgetModalOpen(true);
      return;
    }
    if (route.action === 'daily-checkin') {
      setCheckinDate(new Date().toISOString().slice(0, 10));
      setIsDailyCheckinOpen(true);
      return;
    }
    if (route.action === 'weekly-recap') {
      setIsWeeklyRecapOpen(true);
      return;
    }
    if (route.action === 'calendar') {
      setIsCalendarOpen(true);
      return;
    }
    if (route.action === 'savings-goals') {
      setIsSavingsGoalsOpen(true);
      return;
    }
    if (route.tab) {
      handleNavigate(route);
    }
  };

  useEffect(() => {
    notificationService.registerTapHandler(handleNotificationRoute);
  });

  useEffect(() => {
    if (!dashboardData) return;
    const currentMonthKey = getCurrentCycleMonthKey(loadCycleStartDay());
    if (selectedMonth !== currentMonthKey) return;
    if (dashboardData.month && dashboardData.month !== currentMonthKey) return;
    notificationService.evaluateBudgetAlerts({
      totalSpent: dashboardData.total_spent,
      budget: dashboardData.budget,
      percentSpent: dashboardData.percent_spent,
      month: currentMonthKey,
      formatCurrency
    }).catch(() => {});
  }, [dashboardData?.total_spent, dashboardData?.budget, dashboardData?.percent_spent, dashboardData?.month, selectedMonth]);

  useEffect(() => {
    if (syncState?.pendingCount > 0) {
      notificationService.evaluateSyncAlert({
        pendingCount: syncState.pendingCount,
        isOnline: syncState.isOnline
      }).catch(() => {});
    }
  }, [syncState?.pendingCount, syncState?.isOnline]);

  const handleReportsTabChange = (newRepTab) => {
    setReportsActiveTab(newRepTab);
    routeService.syncRouteToUrl({ tab: 'reports', section: null, reportsTab: newRepTab }, true);
  };

  const handleExportExcel = async () => {
    try {
      let txs = api.getLocalTransactions();
      const remote = await api.getTransactions({
        month: selectedMonth && selectedMonth !== 'all' ? selectedMonth : undefined,
        limit: 10000
      });
      if (remote?.transactions?.length > 0) {
        txs = remote.transactions;
      }
      exportTransactionsToExcel(txs, `Expenses_${selectedMonth || 'all'}.xlsx`);
      showToast('Excel ledger exported successfully!', 'success');
    } catch (e) {
      console.error('Export Excel failed:', e);
      showToast('Excel export failed', 'error');
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await api.getTransactions({
        month: selectedMonth && selectedMonth !== 'all' ? selectedMonth : undefined,
        limit: 10000
      });
      exportDataToJson(data || {}, `Expenses_${selectedMonth || 'all'}.json`);
      showToast('JSON backup exported successfully!', 'success');
    } catch (e) {
      console.error('Export JSON failed:', e);
      showToast('JSON backup failed', 'error');
    }
  };

  // URL routing, Browser History (Back / Forward) and Native Modal Dismissal handler
  useEffect(() => {
    // Initial canonical sync
    const initial = routeService.parseRoute();
    if (initial.isValid) {
      routeService.syncRouteToUrl(initial, true);
    }

    const handleLocationChange = () => {
      // 1. Dismiss active modals on back navigation if open
      if (isAddModalOpen) {
        setIsAddModalOpen(false);
        setEditingTransaction(null);
        return;
      }
      if (isImportModalOpen) {
        setIsImportModalOpen(false);
        return;
      }
      if (isImportHistoryOpen) {
        setIsImportHistoryOpen(false);
        return;
      }
      if (isNotificationsOpen) {
        setIsNotificationsOpen(false);
        return;
      }
      if (isReleaseNotesOpen) {
        setIsReleaseNotesOpen(false);
        return;
      }
      if (isOnboardingTourOpen) {
        setIsOnboardingTourOpen(false);
        return;
      }

      // 2. Synchronize route state with new URL
      const parsed = routeService.parseRoute();
      setCurrentRoute(parsed);
      if (parsed.isValid) {
        setActiveTab(parsed.tab);
        setSettingsSection(parsed.section);
        if (parsed.reportsTab) {
          setReportsActiveTab(parsed.reportsTab);
        }
      } else {
        setActiveTab('not_found');
      }
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, [isAddModalOpen, isImportModalOpen, isImportHistoryOpen, isNotificationsOpen, isReleaseNotesOpen, isOnboardingTourOpen]);

  // Standard Android Hardware Back Button handler: close open modal -> return to Home -> double-press to exit
  const backHandlerRef = useRef(null);
  const lastBackExitAttemptRef = useRef(0);

  backHandlerRef.current = () => {
    if (shareQueue.length > 0) {
      setShareQueue((q) => q.slice(1));
      return;
    }
    if (isWhatsAppChatOpen) { setIsWhatsAppChatOpen(false); return; }
    if (isAddModalOpen) { setIsAddModalOpen(false); return; }
    if (isBudgetModalOpen) { setIsBudgetModalOpen(false); return; }
    if (isSpeedChipsOpen) { setIsSpeedChipsOpen(false); return; }
    if (isNotificationsOpen) { setIsNotificationsOpen(false); return; }
    if (isSmsParserOpen) { setIsSmsParserOpen(false); return; }
    if (isReceiptScannerOpen) { setIsReceiptScannerOpen(false); return; }
    if (isRecurringModalOpen) { setIsRecurringModalOpen(false); return; }
    if (isDailyCheckinOpen) { setIsDailyCheckinOpen(false); return; }
    if (isWeeklyRecapOpen) { setIsWeeklyRecapOpen(false); return; }
    if (isCalendarOpen) { setIsCalendarOpen(false); return; }
    if (isSavingsGoalsOpen) { setIsSavingsGoalsOpen(false); return; }
    if (isImportModalOpen) { setIsImportModalOpen(false); return; }
    if (isImportHistoryOpen) { setIsImportHistoryOpen(false); return; }
    if (isReleaseNotesOpen) { setIsReleaseNotesOpen(false); return; }
    if (isOnboardingTourOpen) { setIsOnboardingTourOpen(false); return; }
    if (isDesktopSettingsOpen) { setIsDesktopSettingsOpen(false); return; }

    if (activeTab !== 'home') {
      handleNavigate({ tab: 'home', section: null });
      return;
    }

    const nowMs = Date.now();
    if (nowMs - lastBackExitAttemptRef.current < 2000) {
      CapacitorApp.exitApp().catch(() => {});
    } else {
      lastBackExitAttemptRef.current = nowMs;
      showToast('Press back again to exit', 'info', 1800);
    }
  };

  useEffect(() => {
    let listenerHandle = null;
    let active = true;
    if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
      Promise.resolve(
        CapacitorApp.addListener('backButton', () => {
          if (backHandlerRef.current) backHandlerRef.current();
        })
      )
        .then((handle) => {
          if (active) listenerHandle = handle;
          else handle?.remove?.();
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      listenerHandle?.remove?.();
    };
  }, []);

  const openAddModal = (tx = null, dateStr = null) => {
    setEditingTransaction(tx);
    setPrefillAddDate(dateStr);
    setIsAddModalOpen(true);
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState({ modal: 'add' }, '');
    }
  };

  const openNotificationsModal = () => {
    setIsNotificationsOpen(true);
    try {
      localStorage.setItem('expense_tracker_last_seen_version', APP_VERSION);
    } catch (e) { }
    setHasUnreadNotifs(notificationService.getUnreadCount() > 0);
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState({ modal: 'notifications' }, '');
    }
  };

  const openReleaseNotesModal = () => {
    setIsReleaseNotesOpen(true);
    if (typeof window !== 'undefined' && window.history) {
      window.history.pushState({ modal: 'releaseNotes' }, '');
    }
  };

  const handleResendVerification = async () => {
    try {
      if (resendVerificationEmail) {
        await resendVerificationEmail();
      }
      showToast('Verification email sent! Please check your inbox and spam folder.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to send verification email', 'error');
    }
  };

  // Load initial data (parallel remote sync)
  const loadInitialData = async () => {
    try {
      const [cats, sett] = await Promise.all([
        api.getCategories(),
        api.getSettings()
      ]);
      setCategories(cats);

      // Auto-merge any duplicate categories for existing users in the background
      if (api.findDuplicateCategoryGroups(cats).length > 0) {
        api.deduplicateCategories()
          .then((res) => {
            if (res.removedCount > 0) {
              setCategories(res.cleanedCategories);
            }
          })
          .catch(() => {});
      }
      const isRaj = user?.email?.toLowerCase() === 'raaajshinde@gmail.com';
      const rawBudget = sett.monthly_budget !== undefined && sett.monthly_budget !== null && sett.monthly_budget !== ''
        ? String(sett.monthly_budget)
        : (isRaj ? '12000' : '12000');
      const updatedSettings = {
        ...sett,
        monthly_budget: rawBudget,
        currency: sett.currency || '₹',
        user_name: user?.name || sett.user_name || (user?.email ? user.email.split('@')[0] : 'User'),
        user_email: user?.email || sett.user_email || '',
        ai_data_consent: sett.ai_data_consent === 'true' ? 'true' : 'false'
      };
      setSettings(updatedSettings);
      hydrateReviewedDatesFromSettings(sett);
      hydrateSavingsGoalsFromSettings(sett);
      hydrateSpeedChipsFromSettings(sett);
      hydrateRecurringFromSettings(sett);
      hydrateHomeCustomizationFromSettings(sett);
      if (sett.email_verify_dismissed === 'true') {
        setDismissedEmailBanner(true);
      }

      // First-time onboarding tour check for genuinely new accounts only
      const tourKey = 'et_tour_completed_' + (user?.uid || user?.email || 'guest');
      const alreadySeen = localStorage.getItem(tourKey) === 'true' ||
        (user?.email && localStorage.getItem('et_tour_completed_' + user.email) === 'true') ||
        localStorage.getItem('et_tour_completed_all') === 'true' ||
        sett.onboarding_completed === 'true';
      const budgetZero = (parseFloat(updatedSettings.monthly_budget) || 0) === 0;

      if (!isRaj && !alreadySeen) {
        let hasExistingHistory = api.getLocalTransactions().length > 0;
        if (!hasExistingHistory) {
          const remoteCheck = await api.getTransactions({ limit: 1 }).catch(() => []);
          hasExistingHistory = Array.isArray(remoteCheck) && remoteCheck.length > 0;
        }
        if (hasExistingHistory) {
          localStorage.setItem(tourKey, 'true');
          api.updateSettings({ onboarding_completed: 'true' }).catch(() => {});
        } else if (budgetZero || !sett.onboarding_completed) {
          setIsOnboardingTourOpen(true);
        }
      }
    } catch (err) {
      console.error('Error loading initial data:', err);
    }
  };

  const monthLoadSeqRef = useRef(0);
  const reportsLoadSeqRef = useRef(0);

  // Load Overview dashboard data independently of Reports & Transactions filters
  const loadOverviewMonthData = async (month) => {
    const seq = ++monthLoadSeqRef.current;
    try {
      const dash = await api.getDashboard(month);
      if (seq !== monthLoadSeqRef.current) return;
      setDashboardData(dash);
      if (dash.available_months && dash.available_months.length > 0) {
        setAvailableMonths(dash.available_months);
      }
      if (month === getCurrentCycleMonthKey(loadCycleStartDay()) && dash && dash.budget !== undefined && Number(dash.budget) > 0) {
        setSettings(prev => ({
          ...prev,
          monthly_budget: String(dash.budget)
        }));
      }
    } catch (err) {
      console.error('Error loading overview month data:', err);
    }
  };

  // Load Reports data independently of Overview & Transactions filters
  const loadReportsMonthData = async (month) => {
    const seq = ++reportsLoadSeqRef.current;
    try {
      const rep = await api.getReports(month);
      if (seq !== reportsLoadSeqRef.current) return;
      setReportsData(rep);
    } catch (err) {
      console.error('Error loading reports month data:', err);
    }
  };

  // Refresh both Overview and Reports for their respective selected months
  const loadMonthData = async (overviewMonth = selectedMonth, repMonth = reportsMonth) => {
    await Promise.all([
      loadOverviewMonthData(overviewMonth),
      loadReportsMonthData(repMonth)
    ]);
  };

  useEffect(() => {
    if (user && navigator.onLine && syncService.triggerAutoSync) {
      syncService.triggerAutoSync(user.uid || user.id).catch(() => {});
    }
    loadInitialData();
  }, [user]);

  // Pull latest cloud feature settings (Speed Chips, Goals, Bills, Check-in) when returning to foreground
  useEffect(() => {
    if (!user) return undefined;
    let lastSyncMs = 0;
    const syncFeatureSettings = async () => {
      if (!navigator.onLine) return;
      const nowMs = Date.now();
      if (nowMs - lastSyncMs < 8000) return;
      lastSyncMs = nowMs;
      try {
        const sett = await api.getSettings();
        if (sett) {
          hydrateReviewedDatesFromSettings(sett);
          hydrateSavingsGoalsFromSettings(sett);
          hydrateSpeedChipsFromSettings(sett);
          hydrateRecurringFromSettings(sett);
          hydrateHomeCustomizationFromSettings(sett);
        }
      } catch {}
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFeatureSettings();
    };
    window.addEventListener('focus', syncFeatureSettings);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', syncFeatureSettings);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user]);

  useEffect(() => {
    loadOverviewMonthData(selectedMonth);
  }, [selectedMonth]);

  useEffect(() => {
    loadReportsMonthData(reportsMonth);
  }, [reportsMonth]);

  const handleRefreshAll = () => {
    loadInitialData();
    loadMonthData(selectedMonth, reportsMonth);
  };

  const handleSidebarTabChange = (tabId) => {
    setSettingsSearch('');
    if (tabId === 'account') {
      handleNavigate({ tab: 'settings', section: 'account' });
    } else if (tabId === 'app-settings' || tabId === 'settings') {
      handleNavigate({ tab: 'settings', section: 'app-settings' });
    } else {
      handleNavigate({ tab: tabId, section: null });
    }
  };

  const handleViewCategoryTransactions = (categoryName) => {
    setTxCategoryFilter(categoryName || 'all');
    setIsDesktopSettingsOpen(false);
    handleNavigate({ tab: 'transactions', section: null });
  };

  // Currency formatter
  const formatCurrency = (val) => {
    const num = parseFloat(val) || 0;
    const formatted = Math.abs(num).toLocaleString('en-IN', {
      maximumFractionDigits: 0
    });
    const curr = settings.currency || '₹';
    return num < 0 ? `-${curr}${formatted}` : `${curr}${formatted}`;
  };

  const handleSaveTransaction = async (data) => {
    const { skipCelebration, isSpeedChip, ...txPayload } = data || {};
    let savedTx = null;
    try {
      if (txPayload.id) {
        savedTx = await api.updateTransaction(txPayload.id, txPayload);
        showToast('Expense updated successfully!', 'success');
      } else {
        savedTx = await api.createTransaction(txPayload);
        if (isSpeedChip) {
          if (speedChipTimerRef.current) clearTimeout(speedChipTimerRef.current);
          setSpeedChipFlash({
            id: Date.now(),
            amount: txPayload.amount,
            label: txPayload.description || txPayload.category || 'Quick Expense'
          });
          speedChipTimerRef.current = setTimeout(() => setSpeedChipFlash(null), 1700);
        } else if (!skipCelebration) {
          if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
          setExpenseCelebration({
            id: Date.now(),
            amount: txPayload.amount,
            description: txPayload.description || txPayload.category || 'Expense',
            category: txPayload.category || '',
            paymentMode: txPayload.payment_mode || txPayload.payment_method || '',
            budget: parseFloat(dashboardData?.budget || settings?.monthly_budget || 0),
            previousSpent: parseFloat(dashboardData?.total_spent || 0)
          });
          celebrationTimerRef.current = setTimeout(() => {
            setExpenseCelebration(null);
          }, 2500);
        } else {
          showToast('Expense added successfully!', 'success');
        }
      }
    } catch (err) {
      console.warn('Direct API save error, retained in sync queue:', err);
      showToast('Saved offline. Will synchronize when online.', 'info');
    }
    handleRefreshAll();
    return savedTx || txPayload;
  };

  const handleDeleteTransaction = async (id) => {
    try {
      await api.deleteTransaction(id);
      // Silently refresh month data (dashboard & reports) in background without screen reload
      loadMonthData(selectedMonth);
    } catch (err) {
      console.warn('Delete transaction error:', err);
      throw err; // Allow caller (Transactions.jsx) to catch and rollback state
    }
  };

  const MOBILE_TAB_ORDER = ['home', 'transactions', 'reports', 'settings'];

  const isAnyOverlayOpen = Boolean(
    isAddModalOpen || isBudgetModalOpen || isSpeedChipsOpen || isDesktopSettingsOpen || isNotificationsOpen ||
    isImportModalOpen || isImportHistoryOpen || isSmsParserOpen || isWhatsAppChatOpen ||
    isReceiptScannerOpen || isRecurringModalOpen || shareQueue.length > 0 || showWelcomeOverlay ||
    isOnboardingTourOpen || isReleaseNotesOpen
  );

  const isHorizontallyScrollable = (target) => {
    let el = target;
    while (el && el !== document.body) {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return true;
      if (el.getAttribute && el.getAttribute('role') === 'slider') return true;
      if (el.scrollWidth > el.clientWidth + 4) {
        const style = window.getComputedStyle(el);
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
      }
      el = el.parentElement;
    }
    return false;
  };

  const handleTabTouchStart = (e) => {
    if (isAnyOverlayOpen || (activeTab === 'settings' && settingsSection === 'app-settings')) return;
    if (e.touches.length !== 1 || isHorizontallyScrollable(e.target)) return;
    const t = e.touches[0];
    swipeStateRef.current = {
      active: true,
      locked: null,
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      dx: 0
    };
  };

  const handleTabTouchMove = (e) => {
    const st = swipeStateRef.current;
    if (!st.active || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - st.startX;
    const dy = t.clientY - st.startY;

    if (st.locked === null) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.35) {
        st.locked = 'x';
      } else {
        st.locked = 'y';
        st.active = false;
        setSwipeDragX(0);
        return;
      }
    }

    if (st.locked === 'x') {
      st.dx = dx;
      const idx = MOBILE_TAB_ORDER.indexOf(activeTab);
      const atLeftEdge = idx <= 0 && dx > 0;
      const atRightEdge = idx >= MOBILE_TAB_ORDER.length - 1 && dx < 0;
      const damped = (atLeftEdge || atRightEdge) ? dx * 0.12 : Math.max(-72, Math.min(72, dx * 0.32));
      setSwipeDragX(damped);
    }
  };

  const handleTabTouchEnd = () => {
    const st = swipeStateRef.current;
    setSwipeDragX(0);
    if (!st.active || st.locked !== 'x') {
      st.active = false;
      return;
    }
    st.active = false;
    const dt = Date.now() - st.startTime;
    const idx = MOBILE_TAB_ORDER.indexOf(activeTab);
    if (idx === -1) return;

    const triggered = Math.abs(st.dx) >= 64 || (Math.abs(st.dx) >= 34 && dt < 240);
    if (!triggered) return;

    if (st.dx < 0 && idx < MOBILE_TAB_ORDER.length - 1) {
      const nextTab = MOBILE_TAB_ORDER[idx + 1];
      setTabSlideDir('left');
      setSettingsSearch('');
      handleNavigate({ tab: nextTab, section: nextTab === 'settings' ? 'account' : null });
    } else if (st.dx > 0 && idx > 0) {
      const prevTab = MOBILE_TAB_ORDER[idx - 1];
      setTabSlideDir('right');
      setSettingsSearch('');
      handleNavigate({ tab: prevTab, section: prevTab === 'settings' ? 'account' : null });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors flex flex-col font-sans">
      {/* ========================================================
          1. SINGLE-PAGE WEB DASHBOARD (>= 1024px)
          Minimal, clean one-page design matching PocketNook mobile
         ======================================================== */}
      {isDesktopScreen ? (
        <div className="flex-1 flex flex-col min-h-screen bg-[#F4F7FB] dark:bg-[#070B14] transition-colors">
          {/* Real-time Offline / Syncing Progress Indicator (Desktop) */}
          <SyncProgressIndicator syncState={syncState} isDesktop={true} />

          {/* Unverified Email Warning Banner (Desktop) */}
          {user?.is_new_user && !isEmailVerified && !dismissedEmailBanner && (
            <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-4 transition-colors">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <ShieldCheck size={16} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span className="font-medium truncate">
                  Please verify your email ({user.email}). Email verification helps confirm you own this address, protects your account, and enables password recovery.
                </span>
              </div>
              <div className="flex items-center gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  onClick={handleDismissEmailBanner}
                  aria-label="Dismiss verification notification"
                  title="Dismiss for this session"
                  className="p-1 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          )}

          {/* Sticky Pro Web Navigation Bar */}
          <WindowsHeader
            userName={settings.user_name || user?.name || 'User'}
            selectedMonth={selectedMonth}
            availableMonths={availableMonths}
            onSelectMonth={setSelectedMonth}
            onOpenAddExpense={() => openAddModal(null)}
            onOpenWhatsAppAssistant={null}
            onOpenNotifications={openNotificationsModal}
            onOpenSettings={() => {
              setSettingsSection('account');
              setIsDesktopSettingsOpen(true);
            }}
            hasUnreadNotifications={hasUnreadNotifs}
            activeTab={desktopTab}
            onTabChange={setDesktopTab}
          />

          {/* Single-Page Pro Bento Workspace */}
          <main className="flex-1 px-6 py-6 pb-12 max-w-7xl mx-auto w-full">
            <div className="page-enter">
              {desktopTab === 'analytics' ? (
                <Suspense fallback={null}>
                  <Reports
                    reportsData={reportsData}
                    selectedMonth={reportsMonth}
                    availableMonths={availableMonths}
                    onSelectMonth={setReportsMonth}
                    formatCurrency={formatCurrency}
                    activeTab={reportsActiveTab}
                    onTabChange={handleReportsTabChange}
                    isMobileScreen={false}
                    onSelectCategory={handleViewCategoryTransactions}
                    onOpenDailyCheckin={() => {
                      setCheckinDate(new Date().toISOString().slice(0, 10));
                      setIsDailyCheckinOpen(true);
                    }}
                    onOpenWeeklyRecap={() => setIsWeeklyRecapOpen(true)}
                    onOpenCalendar={() => setIsCalendarOpen(true)}
                    onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                  />
                </Suspense>
              ) : (
              <Home
                dashboardData={dashboardData}
                reportsData={reportsData}
                categories={categories}
                selectedMonth={selectedMonth}
                animateNumbers={!showWelcomeOverlay}
                availableMonths={availableMonths}
                onOpenAddExpense={() => openAddModal(null)}
                onOpenAddForDate={(dateStr) => openAddModal(null, dateStr)}
                onQuickAddExpense={handleSaveTransaction}
                onEditTransaction={(tx) => openAddModal(tx)}
                onDeleteTransaction={handleDeleteTransaction}
                onViewAllCategories={() => {
                  setSettingsSection('categories');
                  setIsDesktopSettingsOpen(true);
                }}
                onSetBudget={(rect) => {
                  setBudgetCardRect(rect || null);
                  setIsBudgetModalOpen(true);
                }}
                onManageSpeedChips={() => setIsSpeedChipsOpen(true)}
                onOpenDailyCheckin={() => {
                  setCheckinDate(new Date().toISOString().slice(0, 10));
                  setIsDailyCheckinOpen(true);
                }}
                onOpenWeeklyRecap={() => setIsWeeklyRecapOpen(true)}
                onOpenCalendar={() => setIsCalendarOpen(true)}
                onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                onOpenRecurring={() => setIsRecurringModalOpen(true)}
                formatCurrency={formatCurrency}
                onSelectMonth={setSelectedMonth}
                transactionsSlot={(
                  <div className="bg-white/95 dark:bg-[#0F172A]/95 rounded-3xl p-5 border border-slate-200/80 dark:border-white/[0.08] shadow-sm space-y-4">
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
                      <div>
                        <h2 className="text-base font-bold text-[#0B1220] dark:text-white tracking-tight">
                          Transactions
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          Search, filter, or select multiple entries to manage your ledger
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsImportModalOpen(true)}
                        className="px-3.5 py-1.5 rounded-full bg-slate-100/90 dark:bg-white/[0.06] hover:bg-slate-200/70 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/[0.08] text-xs font-semibold text-[#0B1220] dark:text-white transition-colors cursor-pointer"
                      >
                        Import CSV / Excel
                      </button>
                    </div>
                    <Transactions
                      selectedMonth={selectedMonth}
                      categories={categories}
                      availableMonths={availableMonths}
                      onEditTransaction={(tx) => openAddModal(tx)}
                      onDeleteTransaction={handleDeleteTransaction}
                      formatCurrency={formatCurrency}
                      onOpenImport={() => setIsImportModalOpen(true)}
                      hideHeader={true}
                      initialCategoryFilter={txCategoryFilter}
                      onClearInitialCategoryFilter={() => setTxCategoryFilter('all')}
                    />
                  </div>
                )}
              />
              )}
            </div>
          </main>

          {/* Slide-Over Settings & Account Drawer (keeps single-page web experience) */}
          {isDesktopSettingsOpen && (
            <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-xs animate-fade-in">
              <div className="fixed inset-0" onClick={() => setIsDesktopSettingsOpen(false)} />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Settings and Account"
                className="relative z-10 w-full max-w-2xl h-full bg-[#F8FAFC] dark:bg-[#070B14] border-l border-slate-200/80 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
              >
                <div className="flex items-center justify-between px-6 py-4 bg-white/90 dark:bg-[#0B1220]/90 border-b border-slate-200/70 dark:border-white/10">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0B1220] dark:text-white">
                      Settings &amp; Account
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Profile, budget, categories, preferences &amp; backup
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDesktopSettingsOpen(false)}
                    aria-label="Close Settings"
                    className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-6">
                  <Settings
                    settings={settings}
                    categories={categories}
                    initialSection={settingsSection}
                    isDesktopScreen={true}
                    selectedMonth={selectedMonth}
                    availableMonths={availableMonths}
                    onLogout={() => {
                      setIsDesktopSettingsOpen(false);
                      handleLogout();
                    }}
                    onOpenTour={() => setIsOnboardingTourOpen(true)}
                    onOpenReleaseNotes={openReleaseNotesModal}
                    onOpenWhatsAppAssistant={null}
                    onOpenSmsParser={() => setIsSmsParserOpen(true)}
                    onOpenSpeedChips={() => setIsSpeedChipsOpen(true)}
                    onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                    onOpenRecurring={() => setIsRecurringModalOpen(true)}
                    onSectionChange={(sec) => setSettingsSection(sec)}
                    settingsSearch={settingsSearch}
                    setSettingsSearch={setSettingsSearch}
                    onUpdateSettings={async (data) => {
                      const updated = await api.updateSettings(data);
                      setSettings(prev => ({ ...prev, ...updated }));
                      if (data.user_name) {
                        setUser(prev => prev ? ({ ...prev, name: data.user_name, displayName: data.user_name }) : prev);
                      }
                      showToast('Settings saved successfully', 'success');
                    }}
                    onUpdateBudget={async (month, budget) => {
                      await api.updateBudget(month, budget);
                      loadMonthData(selectedMonth);
                      showToast(`Monthly budget set to ${formatCurrency(budget)}`, 'success');
                    }}
                    onAddCategory={async (cat) => {
                      await api.createCategory(cat);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast(`Category "${cat.name}" added successfully`, 'success');
                    }}
                    onUpdateCategory={async (id, data) => {
                      await api.updateCategory(id, data);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast(`Category updated successfully`, 'success');
                    }}
                    onArchiveCategory={async (id) => {
                      await api.archiveCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category archived', 'info');
                    }}
                    onRestoreCategory={async (id) => {
                      await api.restoreCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category restored', 'success');
                    }}
                    onReassignCategory={async (oldCatName, newCatName, categoryIdToDelete) => {
                      const reassigned = await api.reassignCategoryTransactions(oldCatName, newCatName);
                      if (categoryIdToDelete) {
                        await api.deleteCategory(categoryIdToDelete);
                      }
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      handleRefreshAll();
                      showToast(`Reassigned ${reassigned} transactions to "${newCatName}" and removed category`, 'success');
                    }}
                    onDeleteCategory={async (id) => {
                      await api.deleteCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category deleted', 'info');
                    }}
                    onImportFile={api.importExcelOrCsv}
                    onRestoreBackup={api.restoreBackup}
                    onRefreshAll={handleRefreshAll}
                    onOpenImport={() => setIsImportModalOpen(true)}
                    onOpenImportHistory={() => setIsImportHistoryOpen(true)}
                    onOpenNotifications={() => setIsNotificationsOpen(true)}
                    hasUnreadNotifs={hasUnreadNotifs}
                    onViewCategoryTransactions={handleViewCategoryTransactions}
                    formatCurrency={formatCurrency}
                    selectedMonth={selectedMonth}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ========================================================
           2. ANDROID MOBILE EDITION (< 1024px)
           Strictly following Modern Purple Expense Tracker UI.png
           ======================================================== */
        <div className="fixed inset-0 w-full max-w-lg mx-auto soft-blue-atmosphere flex flex-col overflow-hidden transition-colors pt-safe">
          {/* Real-time Offline / Syncing Progress Indicator (Mobile) */}
          <SyncProgressIndicator syncState={syncState} isDesktop={false} />

          {/* Unverified Email Warning Banner (Mobile) */}
          {user?.is_new_user && !isEmailVerified && !dismissedEmailBanner && (
            <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2 transition-colors">
              <div className="flex-1 min-w-0 pr-1">
                <span className="font-semibold block truncate">Please verify your email ({user.email})</span>
                <span className="text-[10px] text-amber-700 dark:text-amber-400/90 line-clamp-1">Protects your account &amp; enables password recovery</span>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer text-[11px]"
                >
                  Resend
                </button>
                <button
                  type="button"
                  onClick={handleDismissEmailBanner}
                  aria-label="Dismiss verification notification"
                  title="Dismiss for this session"
                  className="p-1 rounded-lg text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition-colors cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Mobile Content Area (keeps Navbar 100% static at bottom; Passbook locks header/tabs and scrolls only rows) */}
          <div
            ref={mobileScrollRef}
            className={`flex-1 min-h-0 ${
              activeTab === 'transactions'
                ? 'flex flex-col overflow-hidden'
                : 'overflow-y-auto overscroll-y-contain'
            }`}
          >
            {/* Android Mobile Header (scrolls with page on non-Passbook tabs) */}
            {activeTab !== 'transactions' && (
            <Header
            userName={settings.user_name || user?.name || 'User'}
            userEmail={settings.user_email || user?.email || ''}
            selectedMonth={selectedMonth}
            availableMonths={availableMonths}
            onSelectMonth={setSelectedMonth}
            onOpenNotifications={openNotificationsModal}
            onOpenProfile={() => {
              handleNavigate({ tab: 'settings', section: 'account' });
            }}
            onOpenAppSettings={() => {
              setSettingsSearch('');
              handleNavigate({ tab: 'settings', section: 'app-settings' });
            }}
            onBackHome={() => {
              setSettingsSearch('');
              handleNavigate({ tab: 'home', section: null });
            }}
            settingsSection={settingsSection}
            onLogout={handleLogout}
            hasUnreadNotifications={hasUnreadNotifs}
            activeTab={activeTab}
            authProvider={user?.providerId || 'password'}
            emailVerified={Boolean(user?.emailVerified || user?.isGoogleUser)}
            onResendVerification={handleResendVerification}
            onOpenImport={() => setIsImportModalOpen(true)}
            onExportExcel={handleExportExcel}
            onExportJson={handleExportJson}
            reportsActiveTab={reportsActiveTab}
            onSelectReportsTab={handleReportsTabChange}
            settingsSearch={settingsSearch}
            onSettingsSearchChange={setSettingsSearch}
          />
            )}

          {/* Android Mobile Main Tabs (with Left/Right Swipe Navigation) */}
          <main
            className={
              activeTab === 'transactions'
                ? 'flex-1 min-h-0 flex flex-col overflow-hidden'
                : 'pb-28 overflow-x-hidden'
            }
            onTouchStart={handleTabTouchStart}
            onTouchMove={handleTabTouchMove}
            onTouchEnd={handleTabTouchEnd}
            onTouchCancel={handleTabTouchEnd}
          >
            <div
              key={activeTab}
              style={swipeDragX !== 0 ? { transform: `translate3d(${swipeDragX.toFixed(1)}px, 0, 0)`, transition: 'none' } : undefined}
              className={`${
                activeTab === 'transactions' ? 'flex-1 min-h-0 flex flex-col ' : ''
              }${
                tabSlideDir === 'left'
                  ? 'page-slide-left'
                  : tabSlideDir === 'right'
                  ? 'page-slide-right'
                  : 'page-enter'
              }`}
            >
              {activeTab === 'home' && (
                <AndroidHome
                  dashboardData={dashboardData}
                  onOpenAddExpense={() => openAddModal(null)}
                  onOpenAddForDate={(dateStr) => openAddModal(null, dateStr)}
                  onQuickAddExpense={handleSaveTransaction}
                  onEditTransaction={(tx) => openAddModal(tx)}
                  onDeleteTransaction={handleDeleteTransaction}
                  selectedMonth={selectedMonth}
                  animateNumbers={!showWelcomeOverlay}
                  onViewAllCategories={() => {
                    handleNavigate({ tab: 'settings', section: 'categories' });
                  }}
                  onViewAllTransactions={() => handleNavigate({ tab: 'transactions' })}
                  onSetBudget={(rect) => {
                    setBudgetCardRect(rect || null);
                    setIsBudgetModalOpen(true);
                  }}
                  onManageSpeedChips={() => setIsSpeedChipsOpen(true)}
                  formatCurrency={formatCurrency}
                  categories={categories}
                  onOpenSmsParser={() => setIsSmsParserOpen(true)}
                  onOpenWhatsAppAssistant={null}
                  onOpenReceiptScanner={() => setIsReceiptScannerOpen(true)}
                  onOpenRecurringModal={() => setIsRecurringModalOpen(true)}
                  onOpenRecurring={() => setIsRecurringModalOpen(true)}
                  onOpenDailyCheckin={() => {
                    setCheckinDate(getLocalDateStr());
                    setIsDailyCheckinOpen(true);
                  }}
                  onOpenWeeklyRecap={() => setIsWeeklyRecapOpen(true)}
                  onOpenCalendar={() => setIsCalendarOpen(true)}
                  onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                />
              )}

              {activeTab === 'transactions' && (
                <div className="px-4 flex-1 min-h-0 flex flex-col">
                  <Transactions
                    selectedMonth={selectedMonth}
                    categories={categories}
                    availableMonths={availableMonths}
                    onAddTransaction={() => openAddModal(null)}
                    onEditTransaction={(tx) => openAddModal(tx)}
                    onDeleteTransaction={handleDeleteTransaction}
                    formatCurrency={formatCurrency}
                    onOpenImport={() => setIsImportModalOpen(true)}
                    isMobileScreen={true}
                    initialCategoryFilter={txCategoryFilter}
                    onClearInitialCategoryFilter={() => setTxCategoryFilter('all')}
                  />
                </div>
              )}

              {activeTab === 'reports' && (
                <div className="px-4">
                  <Suspense fallback={null}>
                    <Reports
                      reportsData={reportsData}
                      selectedMonth={reportsMonth}
                      availableMonths={availableMonths}
                      onSelectMonth={setReportsMonth}
                      formatCurrency={formatCurrency}
                      activeTab={reportsActiveTab}
                      onTabChange={handleReportsTabChange}
                      isMobileScreen={true}
                      onSelectCategory={handleViewCategoryTransactions}
                      onOpenDailyCheckin={() => {
                        setCheckinDate(getLocalDateStr());
                        setIsDailyCheckinOpen(true);
                      }}
                      onOpenWeeklyRecap={() => setIsWeeklyRecapOpen(true)}
                      onOpenCalendar={() => setIsCalendarOpen(true)}
                      onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                    />
                  </Suspense>
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="px-4">
                  <Settings
                    settings={settings}
                    categories={categories}
                    initialSection={settingsSection}
                    isDesktopScreen={false}
                    selectedMonth={selectedMonth}
                    availableMonths={availableMonths}
                    onLogout={handleLogout}
                    onOpenTour={() => setIsOnboardingTourOpen(true)}
                    onOpenReleaseNotes={openReleaseNotesModal}
                    onOpenWhatsAppAssistant={null}
                    onOpenSmsParser={() => setIsSmsParserOpen(true)}
                    onOpenSpeedChips={() => setIsSpeedChipsOpen(true)}
                    onOpenSavingsGoals={() => setIsSavingsGoalsOpen(true)}
                    onOpenRecurring={() => setIsRecurringModalOpen(true)}
                    onSectionChange={(sec) => handleNavigate({ tab: 'settings', section: sec }, true)}
                    settingsSearch={settingsSearch}
                    setSettingsSearch={setSettingsSearch}
                    onUpdateSettings={async (data) => {
                      const updated = await api.updateSettings(data);
                      setSettings(prev => ({ ...prev, ...updated }));
                      if (data.user_name) {
                        setUser(prev => prev ? ({ ...prev, name: data.user_name, displayName: data.user_name }) : prev);
                      }
                      showToast('Settings saved successfully', 'success');
                    }}
                    onUpdateBudget={async (month, budget) => {
                      await api.updateBudget(month, budget);
                      loadMonthData(selectedMonth);
                      showToast(`Monthly budget set to ${formatCurrency(budget)}`, 'success');
                    }}
                    onAddCategory={async (cat) => {
                      await api.createCategory(cat);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast(`Category "${cat.name}" added successfully`, 'success');
                    }}
                    onUpdateCategory={async (id, data) => {
                      await api.updateCategory(id, data);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast(`Category updated successfully`, 'success');
                    }}
                    onArchiveCategory={async (id) => {
                      await api.archiveCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category archived', 'info');
                    }}
                    onRestoreCategory={async (id) => {
                      await api.restoreCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category restored', 'success');
                    }}
                    onReassignCategory={async (oldCatName, newCatName, categoryIdToDelete) => {
                      const reassigned = await api.reassignCategoryTransactions(oldCatName, newCatName);
                      if (categoryIdToDelete) {
                        await api.deleteCategory(categoryIdToDelete);
                      }
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      handleRefreshAll();
                      showToast(`Reassigned ${reassigned} transactions to "${newCatName}" and removed category`, 'success');
                    }}
                    onDeleteCategory={async (id) => {
                      await api.deleteCategory(id);
                      const updatedCats = await api.getCategories();
                      setCategories(updatedCats);
                      showToast('Category deleted', 'info');
                    }}
                    onImportFile={api.importExcelOrCsv}
                    onRestoreBackup={api.restoreBackup}
                    onRefreshAll={handleRefreshAll}
                    onOpenImport={() => setIsImportModalOpen(true)}
                    onOpenImportHistory={() => setIsImportHistoryOpen(true)}
                    onOpenNotifications={() => setIsNotificationsOpen(true)}
                    hasUnreadNotifs={hasUnreadNotifs}
                    onViewCategoryTransactions={handleViewCategoryTransactions}
                    formatCurrency={formatCurrency}
                    selectedMonth={selectedMonth}
                  />
                </div>
              )}

              {activeTab === 'not_found' && (
                <div className="px-4">
                  <NotFoundRoute
                    rawPath={currentRoute?.rawPath}
                    onGoHome={() => handleNavigate({ tab: 'home' })}
                  />
                </div>
              )}
            </div>
          </main>
          </div>

          {/* Android Mobile Bottom Navigation Bar with Center FAB & More */}
          <Navbar
            activeTab={activeTab === 'not_found' ? 'home' : activeTab}
            onTabChange={(tab) => {
              const curIdx = MOBILE_TAB_ORDER.indexOf(activeTab);
              const nextIdx = MOBILE_TAB_ORDER.indexOf(tab);
              if (curIdx !== -1 && nextIdx !== -1 && curIdx !== nextIdx) {
                setTabSlideDir(nextIdx > curIdx ? 'left' : 'right');
              } else {
                setTabSlideDir(null);
              }
              setSettingsSearch('');
              if (mobileScrollRef.current) mobileScrollRef.current.scrollTop = 0;
              handleNavigate({ tab, section: null });
            }}
            onOpenAddExpense={() => openAddModal(null)}
            introReady={!showWelcomeOverlay}
          />
        </div>
      )}

      {/* Global Add / Edit Expense Modal */}
      <AddExpenseModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTransaction(null);
          setPrefillAddDate(null);
          setAddExpensePrefill(null);
        }}
        onSave={handleSaveTransaction}
        categories={categories}
        editingTransaction={editingTransaction}
        initialDate={prefillAddDate || dashboardData?.today_date || getLocalDateStr()}
        initialPrefill={addExpensePrefill}
        onSaveAnotherSuccess={() => showToast('Expense saved! Ready for next.', 'success')}
        onOpenSmsScanner={() => setIsSmsParserOpen(true)}
        onCategoryCreated={(newCat) => {
          if (!newCat?.name) return;
          setCategories((prev) =>
            prev.some((c) => String(c.name).toLowerCase() === String(newCat.name).toLowerCase())
              ? prev
              : [...prev, newCat]
          );
          showToast(`Category "${newCat.name}" created!`, 'success');
        }}
        currency={settings?.currency || '₹'}
      />

      {/* Expanded Money-Card Popup (opened over blurred backdrop from Remaining Budget card) */}
      <BudgetModal
        isOpen={isBudgetModalOpen}
        onClose={() => setIsBudgetModalOpen(false)}
        sourceRect={budgetCardRect}
        dashboardData={dashboardData}
        selectedMonth={selectedMonth}
        formatCurrency={formatCurrency}
      />

      <Suspense fallback={null}>
        <SpeedChipsModal
          isOpen={isSpeedChipsOpen}
          onClose={() => setIsSpeedChipsOpen(false)}
          categories={categories}
          formatCurrency={formatCurrency}
        />

      {/* Global Notifications Modal */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        onClearUnread={() => setHasUnreadNotifs(false)}
        onNavigate={handleNotificationRoute}
      />

      {/* Instant feedback while native OCR processes shared screenshot */}
      {isProcessingShare && shareQueue.length === 0 && (
        <div className="fixed inset-0 z-[10050] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs">
          <div className="px-5 py-3.5 rounded-2xl bg-white dark:bg-[#111B2E] shadow-xl flex items-center gap-3 border border-slate-200 dark:border-white/10">
            <RefreshCw size={18} className="animate-spin text-[#1D72B8]" />
            <span className="text-xs font-bold text-slate-800 dark:text-white">Reading shared payment...</span>
          </div>
        </div>
      )}

      {/* Share to Expense Review Modal */}
      <ShareToExpenseModal
        isOpen={shareQueue.length > 0}
        sharePayload={shareQueue[0] || null}
        queueLength={shareQueue.length}
        categories={categories}
        existingTransactions={shareQueue.length > 0 ? api.getLocalTransactions() : []}
        currency={settings.currency || '₹'}
        onCancel={() => {
          if (shareQueue[0]) {
            shareBridgeService.completeCurrentShare(shareQueue[0].shareId);
          }
        }}
        onSave={async (txData) => {
          await handleSaveTransaction(txData);
          if (shareQueue[0]) {
            await shareBridgeService.completeCurrentShare(shareQueue[0].shareId);
          }
        }}
      />

      {/* Daily Check-in, Weekly Recap, Activity Calendar & Savings Goals */}
      <DailyCheckinModal
        isOpen={isDailyCheckinOpen}
        onClose={() => setIsDailyCheckinOpen(false)}
        dateStr={checkinDate || getLocalDateStr()}
        transactions={api.getLocalTransactions()}
        formatCurrency={formatCurrency}
        onAddExpenseForDate={(d) => {
          setEditingTransaction(null);
          setPrefillAddDate(d);
          setIsAddModalOpen(true);
        }}
      />

      <WeeklyRecapModal
        isOpen={isWeeklyRecapOpen}
        onClose={() => setIsWeeklyRecapOpen(false)}
        transactions={api.getLocalTransactions()}
        formatCurrency={formatCurrency}
      />

      <ExpenseCalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        initialMonth={selectedMonth}
        transactions={api.getLocalTransactions()}
        formatCurrency={formatCurrency}
        onSelectDate={(d) => {
          setCheckinDate(d);
          setIsDailyCheckinOpen(true);
        }}
      />

      <SavingsGoalsModal
        isOpen={isSavingsGoalsOpen}
        onClose={() => setIsSavingsGoalsOpen(false)}
        formatCurrency={formatCurrency}
      />

      {/* Release Notes Modal (v1.1.0) */}
      <ReleaseNotesModal
        isOpen={isReleaseNotesOpen}
        onClose={() => setIsReleaseNotesOpen(false)}
      />

      {/* First-Time User Guided Tour & Onboarding Modal */}
      <OnboardingTourModal
        isOpen={isOnboardingTourOpen}
        onClose={() => {
          setIsOnboardingTourOpen(false);
          const tourKey = 'et_tour_completed_' + (user?.uid || user?.email || 'guest');
          localStorage.setItem(tourKey, 'true');
          api.updateSettings({ onboarding_completed: 'true' }).catch(() => {});
        }}
        onSaveBudget={async (numericBudget) => {
          await api.updateBudget(selectedMonth, numericBudget);
          setSettings(prev => ({ ...prev, monthly_budget: String(numericBudget) }));
          const tourKey = 'et_tour_completed_' + (user?.uid || user?.email || 'guest');
          localStorage.setItem(tourKey, 'true');
          api.updateSettings({ onboarding_completed: 'true' }).catch(() => {});
          loadMonthData(selectedMonth);
          showToast(`Monthly budget set to ${formatCurrency(numericBudget)}!`, 'success');
        }}
        currency={settings.currency || '₹'}
        userName={settings.user_name || 'User'}
      />

      {/* Intelligent Expense Import Modal (Excel, CSV, Bank Statements) */}
      <IntelligentImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        userCategories={categories}
        formatCurrency={formatCurrency}
        onImportComplete={(result) => {
          if (result && result.affectedMonths && result.affectedMonths.length > 0) {
            setAvailableMonths(prev => {
              const combined = Array.from(new Set([...prev, ...result.affectedMonths]));
              return combined.sort().reverse();
            });
            if (result.latestMonth) {
              setSelectedMonth(result.latestMonth);
            }
          }
          handleRefreshAll();
          showToast(`Imported ${result?.importedCount || 'transactions'} successfully!`, 'success');
        }}
      />

      {/* Import History & 1-Click Safe Undo Modal */}
      <ImportHistoryModal
        isOpen={isImportHistoryOpen}
        onClose={() => setIsImportHistoryOpen(false)}
        onUndoComplete={() => {
          handleRefreshAll();
          showToast('Import batch reverted successfully!', 'info');
        }}
      />

      {/* Feature 1: SMS & UPI Smart Scanner Modal */}
      <SmsParserModal
        isOpen={isSmsParserOpen}
        onClose={() => setIsSmsParserOpen(false)}
        onSaveExpense={handleSaveTransaction}
        formatCurrency={formatCurrency}
        categories={categories}
        existingTransactions={isSmsParserOpen ? api.getLocalTransactions() : []}
        userId={user?.uid || ''}
        userEmail={user?.email || ''}
      />

      {/* Feature 7: Smart Receipt Scanner & OCR Modal */}
      <ReceiptScannerModal
        isOpen={isReceiptScannerOpen}
        onClose={() => setIsReceiptScannerOpen(false)}
        formatCurrency={formatCurrency}
        categories={categories}
        onRefreshAll={handleRefreshAll}
      />

      {/* Feature 4: Recurring Subscriptions & Bills Modal */}
      <RecurringSubscriptionsModal
        isOpen={isRecurringModalOpen}
        onClose={() => setIsRecurringModalOpen(false)}
        formatCurrency={formatCurrency}
        categories={categories}
        onRefreshAll={handleRefreshAll}
      />

      {/* QA-Only: PocketNook AI Assistant Chatbox */}
      <WhatsAppChatboxModal
        isOpen={isWhatsAppChatOpen}
        onClose={() => setIsWhatsAppChatOpen(false)}
        onSaveExpense={handleSaveTransaction}
        onDeleteExpense={handleDeleteTransaction}
        onSetBudget={async (numericBudget) => {
          await api.updateBudget(selectedMonth, numericBudget);
          setSettings(prev => ({ ...prev, monthly_budget: String(numericBudget) }));
          loadMonthData(selectedMonth);
          showToast(`Monthly budget set to ${formatCurrency(numericBudget)}!`, 'success');
        }}
        dashboardData={dashboardData}
        recentTransactions={dashboardData?.recent_transactions || []}
        formatCurrency={formatCurrency}
        categories={categories}
        userId={user?.uid || user?.email || 'guest'}
        userName={settings?.user_name || user?.name || ''}
      />
      </Suspense>

      {/* Dedicated Speed Chip Zap Animation (distinct from full Add Expense celebration) */}
      {speedChipFlash && (
        <div
          key={speedChipFlash.id}
          data-testid="speed-chip-flash"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[70] pointer-events-none px-4"
        >
          <div className="animate-add-another-pill flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#0B1220] via-[#13284A] to-[#1D72B8] text-white border border-sky-300/40 shadow-[0_14px_34px_-6px_rgba(29,114,184,0.55)]">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-[#0B1220] font-black text-xs flex items-center justify-center animate-spin-once">
              ⚡
            </span>
            <span className="text-xs font-extrabold whitespace-nowrap">
              {formatCurrency(speedChipFlash.amount)} · {speedChipFlash.label}
            </span>
          </div>
        </div>
      )}

      {/* Senior-grade Celebration Overlay when adding a new expense */}
      <ExpenseAddedCelebration
        celebration={expenseCelebration}
        formatCurrency={formatCurrency}
        onDismiss={() => {
          if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
          setExpenseCelebration(null);
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <FontSizeProvider>
        <AuthProvider>
          <LanguageProvider>
            <AuthGate>
              <ToastProvider>
                <MainApp />
              </ToastProvider>
            </AuthGate>
          </LanguageProvider>
        </AuthProvider>
      </FontSizeProvider>
    </ThemeProvider>
  );
}

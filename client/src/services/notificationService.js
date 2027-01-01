/**
 * Central Notification Service for PocketNook
 *
 * Unifies:
 *  1. Persistent In-App Notification Centre store (read/unread, dismiss, history, tap routing)
 *  2. Android Local Notifications via Capacitor bridge (channels, runtime permissions, scheduling)
 *  3. Graceful Web/PWA Notification fallback when running in a browser
 *
 * Uses local-only event evaluation and scheduling (no FCM / backend push required).
 * Does not request SCHEDULE_EXACT_ALARM.
 */

import { getLocalTransactions } from './api';
import { getReviewedDates } from './habitAnalyticsService';

function getCurrentUserId() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return 'guest';
  try {
    const direct = localStorage.getItem('expense_tracker_current_user_id');
    if (direct) return direct;
    const rawSession = localStorage.getItem('expense_tracker_auth_session');
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      if (parsed?.uid) return String(parsed.uid);
    }
    return 'guest';
  } catch {
    return 'guest';
  }
}

function getLocalDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

import { LocalNotifications } from '@capacitor/local-notifications';

const PREFS_STORAGE_KEY = 'expense_tracker_notification_prefs';
const NOTIFS_STORAGE_PREFIX = 'expense_tracker_notifications_';
const LEGACY_READ_PREFIX = 'expense_tracker_read_notifs_';
const LAST_BACKUP_PREFIX = 'expense_tracker_last_backup_at_';
const COOLDOWN_PREFIX = 'expense_tracker_notif_cooldowns_';

const MAX_STORED_NOTIFICATIONS = 60;

// Deterministic numeric IDs for Capacitor LocalNotifications schedules
const SCHEDULE_IDS = {
  DAILY_REMINDER: 1001,
  DAILY_REMINDER_BASE: 1010,
  WEEKLY_SUMMARY: 1002,
  BACKUP_REMINDER: 1003,
  CUSTOM_BASE: 2000
};
const DAILY_REMINDER_WINDOW_DAYS = 7;

function hasLoggedOrReviewedToday() {
  const todayKey = getLocalDateKey();
  try {
    const txs = getLocalTransactions();
    if (Array.isArray(txs) && txs.some((t) => String(t?.date || '').slice(0, 10) === todayKey && !t?.is_transfer && t?.type !== 'transfer')) {
      return true;
    }
  } catch (e) {}
  try {
    if (getReviewedDates()?.[todayKey]) return true;
  } catch (e) {}
  return false;
}

export const ANDROID_CHANNELS = [
  {
    id: 'pocketnook_reminders',
    name: 'Expense Reminders',
    description: 'Daily expense logging reminders and custom user reminders',
    importance: 4,
    visibility: 1,
    vibration: true,
    sound: 'default'
  },
  {
    id: 'pocketnook_budget',
    name: 'Budget Alerts',
    description: '80% warning and 100% exceeded monthly budget alerts',
    importance: 4,
    visibility: 1,
    vibration: true,
    sound: 'default'
  },
  {
    id: 'pocketnook_summaries',
    name: 'Weekly Summaries',
    description: 'Weekly spending digest and pace recaps',
    importance: 3,
    visibility: 1,
    vibration: false,
    sound: 'default'
  },
  {
    id: 'pocketnook_sync_backup',
    name: 'Sync & Backup',
    description: 'Pending Google Sheets sync and periodic backup reminders',
    importance: 3,
    visibility: 1,
    vibration: false,
    sound: 'default'
  },
  {
    id: 'pocketnook_updates',
    name: 'App Updates',
    description: 'New PocketNook version and release notes',
    importance: 2,
    visibility: 1,
    vibration: false
  }
];

export const DEFAULT_NOTIFICATION_PREFS = {
  systemEnabled: true,
  dailyReminder: true,
  dailyReminderTime: '20:00',
  notify80: true,
  notify100: true,
  weeklySummary: true,
  syncAlerts: true,
  notifySync: true, // legacy alias kept in sync with syncAlerts
  backupReminders: true,
  appUpdates: true,
  customReminders: []
};

// ---------------------------------------------------------------------------
// Internal runtime state & platform bridge
// ---------------------------------------------------------------------------

const listeners = new Set();
let tapHandler = null;
let nativeListenersRegistered = false;
let channelsCreated = false;

function isBrowser() {
  return typeof window !== 'undefined';
}

function getNativeLocalNotifications() {
  if (!isBrowser()) return null;
  const cap = window.Capacitor;
  if (!cap) return null;
  const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
  if (!isNative) return null;
  return LocalNotifications || cap.Plugins?.LocalNotifications || null;
}

export function isNativeAndroid() {
  if (!isBrowser()) return false;
  const cap = window.Capacitor;
  if (!cap) return false;
  const isNative = typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : false;
  const platform = typeof cap.getPlatform === 'function' ? cap.getPlatform() : '';
  return isNative && platform === 'android';
}

function getStorageKey(prefix, userId = getCurrentUserId()) {
  return `${prefix}${userId || 'guest'}`;
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function hashStringToPositiveInt(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 2000000000 + 3000;
}

function notifySubscribers() {
  const snapshot = getSnapshot();
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch (err) {
      console.warn('[NotificationService] Subscriber error:', err);
    }
  });
}

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

export function getPreferences() {
  if (!isBrowser()) return { ...DEFAULT_NOTIFICATION_PREFS };
  const saved = safeJsonParse(localStorage.getItem(PREFS_STORAGE_KEY), {});
  const syncAlerts = saved.syncAlerts !== undefined
    ? Boolean(saved.syncAlerts)
    : (saved.notifySync !== undefined ? Boolean(saved.notifySync) : true);

  return {
    ...DEFAULT_NOTIFICATION_PREFS,
    ...saved,
    syncAlerts,
    notifySync: syncAlerts,
    customReminders: Array.isArray(saved.customReminders) ? saved.customReminders : []
  };
}

export function savePreferences(partialPrefs) {
  const current = getPreferences();
  const next = {
    ...current,
    ...partialPrefs
  };

  if (Object.prototype.hasOwnProperty.call(partialPrefs, 'syncAlerts')) {
    next.notifySync = Boolean(partialPrefs.syncAlerts);
  } else if (Object.prototype.hasOwnProperty.call(partialPrefs, 'notifySync')) {
    next.syncAlerts = Boolean(partialPrefs.notifySync);
  }

  if (isBrowser()) {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.warn('[NotificationService] Failed to persist preferences:', err);
    }
  }

  // Re-sync schedules whenever preferences change
  syncSchedules().catch(() => {});
  notifySubscribers();
  return next;
}

// ---------------------------------------------------------------------------
// Permissions (Android 13+ POST_NOTIFICATIONS & Web fallback)
// ---------------------------------------------------------------------------

export async function getPermissionStatus() {
  const native = getNativeLocalNotifications();
  if (native && typeof native.checkPermissions === 'function') {
    try {
      const res = await native.checkPermissions();
      const state = res?.display || 'prompt';
      return { platform: 'android', state, canPrompt: state !== 'denied' };
    } catch {
      return { platform: 'android', state: 'prompt', canPrompt: true };
    }
  }

  if (isBrowser() && 'Notification' in window) {
    const perm = window.Notification.permission;
    const state = perm === 'default' ? 'prompt' : perm;
    return { platform: 'web', state, canPrompt: state === 'prompt' };
  }

  return { platform: 'none', state: 'unavailable', canPrompt: false };
}

export async function requestSystemPermission() {
  const native = getNativeLocalNotifications();
  if (native && typeof native.requestPermissions === 'function') {
    try {
      const res = await native.requestPermissions();
      const state = res?.display || 'denied';
      if (state === 'granted') {
        await ensureAndroidChannels();
        await syncSchedules();
      }
      notifySubscribers();
      return { platform: 'android', state };
    } catch (err) {
      console.warn('[NotificationService] Native permission request failed:', err);
      return { platform: 'android', state: 'denied' };
    }
  }

  if (isBrowser() && 'Notification' in window) {
    try {
      const perm = await window.Notification.requestPermission();
      const state = perm === 'default' ? 'prompt' : perm;
      notifySubscribers();
      return { platform: 'web', state };
    } catch {
      return { platform: 'web', state: 'denied' };
    }
  }

  return { platform: 'none', state: 'unavailable' };
}

export async function ensureAndroidChannels() {
  if (channelsCreated) return;
  const native = getNativeLocalNotifications();
  if (!native || typeof native.createChannel !== 'function') return;

  try {
    for (const channel of ANDROID_CHANNELS) {
      await native.createChannel(channel);
    }
    channelsCreated = true;
  } catch (err) {
    console.warn('[NotificationService] Channel creation warning:', err);
  }
}

// ---------------------------------------------------------------------------
// Persistent Notification Store (In-App Notification Centre)
// ---------------------------------------------------------------------------

function loadStoredNotifications(userId = getCurrentUserId()) {
  if (!isBrowser()) return [];
  const key = getStorageKey(NOTIFS_STORAGE_PREFIX, userId);
  const parsed = safeJsonParse(localStorage.getItem(key), []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((item) => item && item.id && !item.dismissed);
}

function saveStoredNotifications(items, userId = getCurrentUserId()) {
  if (!isBrowser()) return;
  const key = getStorageKey(NOTIFS_STORAGE_PREFIX, userId);
  try {
    const trimmed = items.slice(0, MAX_STORED_NOTIFICATIONS);
    localStorage.setItem(key, JSON.stringify(trimmed));
  } catch (err) {
    console.warn('[NotificationService] Failed to save notifications:', err);
  }
}

function getLegacyReadIds(userId = getCurrentUserId()) {
  if (!isBrowser()) return [];
  const legacyKey = getStorageKey(LEGACY_READ_PREFIX, userId);
  const parsed = safeJsonParse(localStorage.getItem(legacyKey), []);
  return Array.isArray(parsed) ? parsed : [];
}

function getCooldownMap(userId = getCurrentUserId()) {
  if (!isBrowser()) return {};
  return safeJsonParse(localStorage.getItem(getStorageKey(COOLDOWN_PREFIX, userId)), {});
}

function setCooldownTimestamp(eventKey, timestamp = Date.now(), userId = getCurrentUserId()) {
  if (!isBrowser() || !eventKey) return;
  const map = getCooldownMap(userId);
  map[eventKey] = timestamp;
  try {
    localStorage.setItem(getStorageKey(COOLDOWN_PREFIX, userId), JSON.stringify(map));
  } catch {}
}

export function getNotifications(userId = getCurrentUserId()) {
  const items = loadStoredNotifications(userId);
  const legacyRead = getLegacyReadIds(userId);
  return items
    .map((item) => ({
      ...item,
      read: Boolean(item.read || legacyRead.includes(item.id) || legacyRead.includes(item.eventKey))
    }))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export function getUnreadCount(userId = getCurrentUserId()) {
  return getNotifications(userId).filter((n) => !n.read).length;
}

export function getSnapshot(userId = getCurrentUserId()) {
  const notifications = getNotifications(userId);
  return {
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
    prefs: getPreferences()
  };
}

export function subscribe(listener) {
  listeners.add(listener);
  listener(getSnapshot());
  return () => listeners.delete(listener);
}

export function markAsRead(id) {
  if (!id) return;
  const userId = getCurrentUserId();
  const items = loadStoredNotifications(userId);
  const updated = items.map((item) => (item.id === id ? { ...item, read: true } : item));
  saveStoredNotifications(updated, userId);
  notifySubscribers();
}

export function markAllAsRead() {
  const userId = getCurrentUserId();
  const items = loadStoredNotifications(userId);
  const updated = items.map((item) => ({ ...item, read: true }));
  saveStoredNotifications(updated, userId);
  notifySubscribers();
}

export function dismissNotification(id) {
  if (!id) return;
  const userId = getCurrentUserId();
  const items = loadStoredNotifications(userId).filter((item) => item.id !== id);
  saveStoredNotifications(items, userId);
  notifySubscribers();
}

export function clearAllNotifications() {
  const userId = getCurrentUserId();
  saveStoredNotifications([], userId);
  notifySubscribers();
}

// ---------------------------------------------------------------------------
// Core Event Emitter (Single Source of Truth -> In-App + System Notification)
// ---------------------------------------------------------------------------

/**
 * Emits a notification event once per deduplication/cooldown window.
 * Keeps in-app Notification Centre and Android system tray synchronized without duplicates.
 */
export async function emitNotification({
  eventKey,
  type = 'info', // 'warning' | 'update' | 'success' | 'info' | 'reminder'
  category = 'general',
  channelId = 'pocketnook_reminders',
  title,
  body,
  route = { tab: 'home' },
  actionText = null,
  cooldownMs = 0,
  systemNotify = true
}) {
  if (!title || !body) return null;

  const userId = getCurrentUserId();
  const now = Date.now();
  const items = loadStoredNotifications(userId);

  if (eventKey) {
    const existingIdx = items.findIndex((n) => n.eventKey === eventKey);
    const existing = existingIdx >= 0 ? items[existingIdx] : null;
    if (existing) {
      if (cooldownMs > 0) {
        const cooldowns = getCooldownMap(userId);
        const lastAt = cooldowns[eventKey] || existing.createdAt || 0;
        if (now - lastAt < cooldownMs) {
          // If title/body changed (e.g. pending sync count updated), refresh existing card in place
          if (existing.title !== title || existing.body !== body) {
            const updatedItems = items.map((n, idx) => (
              idx === existingIdx ? { ...n, title, body, route, actionText } : n
            ));
            saveStoredNotifications(updatedItems, userId);
            notifySubscribers();
          }
          return null;
        }
      } else {
        return null;
      }
    } else if (cooldownMs > 0) {
      const cooldowns = getCooldownMap(userId);
      const lastAt = cooldowns[eventKey] || 0;
      if (now - lastAt < cooldownMs) {
        return null;
      }
    }
  }

  const id = eventKey || `notif_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const record = {
    id,
    eventKey: eventKey || id,
    type,
    category,
    channelId,
    title,
    body,
    route,
    actionText,
    createdAt: now,
    read: false,
    dismissed: false
  };

  const nextItems = eventKey
    ? [record, ...items.filter((n) => n.eventKey !== eventKey)]
    : [record, ...items];
  saveStoredNotifications(nextItems, userId);
  if (eventKey) {
    setCooldownTimestamp(eventKey, now, userId);
  }
  notifySubscribers();

  if (systemNotify) {
    await dispatchSystemNotificationNow(record);
  }

  return record;
}

async function dispatchSystemNotificationNow(record) {
  const prefs = getPreferences();
  if (!prefs.systemEnabled) return;

  const perm = await getPermissionStatus();
  if (perm.state !== 'granted') return;

  const native = getNativeLocalNotifications();
  if (native && typeof native.schedule === 'function') {
    try {
      await ensureAndroidChannels();
      await native.schedule({
        notifications: [
          {
            id: hashStringToPositiveInt(record.eventKey || record.id),
            title: record.title,
            body: record.body,
            channelId: record.channelId || 'pocketnook_reminders',
            smallIcon: 'ic_stat_pocketnook',
            iconColor: '#1D72B8',
            extra: {
              notificationId: record.id,
              route: record.route || { tab: 'home' }
            }
          }
        ]
      });
      return;
    } catch (err) {
      console.warn('[NotificationService] Native schedule dispatch failed:', err);
    }
  }

  // Browser / PWA fallback when running outside Capacitor
  if (isBrowser() && 'Notification' in window && window.Notification.permission === 'granted') {
    try {
      const n = new window.Notification(record.title, {
        body: record.body,
        icon: './icon-192.png',
        tag: record.eventKey || record.id
      });
      n.onclick = () => {
        window.focus();
        handleNotificationTap(record);
        n.close();
      };
    } catch {
      // Ignore environments where Notification constructor is restricted (e.g. Android WebView without Capacitor plugin)
    }
  }
}

// ---------------------------------------------------------------------------
// Real-Event Evaluators (Never generate notifications for events that didn't happen)
// ---------------------------------------------------------------------------

export async function recordAppUpdateIfNeeded({ version, shortDate, releaseTime, changelog }) {
  const prefs = getPreferences();
  if (!prefs.appUpdates || !version) return;

  await emitNotification({
    eventKey: `app-update-${version}`,
    type: 'update',
    category: 'updates',
    channelId: 'pocketnook_updates',
    title: `PocketNook Updated to ${version}`,
    body: `${changelog || 'New improvements and bug fixes'} (${shortDate || ''} ${releaseTime || ''})`.trim(),
    route: { action: 'release-notes' },
    actionText: "See What's New",
    systemNotify: false // App update toast already notifies in-app; keep tray clean on cold start
  });
}

export async function evaluateBudgetAlerts({ totalSpent, budget, percentSpent, month, formatCurrency }) {
  const prefs = getPreferences();
  const numericBudget = Number(budget) || 0;
  const numericSpent = Number(totalSpent) || 0;
  const pct = Math.round(Number(percentSpent) || 0);
  const fmt = typeof formatCurrency === 'function' ? formatCurrency : (v) => `₹${Math.round(v)}`;
  const currentMonthKey = getLocalDateKey().slice(0, 7);
  const monthKey = month || currentMonthKey;

  if (numericBudget <= 0 || monthKey !== currentMonthKey) return;

  if (pct >= 100 && prefs.notify100) {
    await emitNotification({
      eventKey: `budget-exceeded-${monthKey}`,
      type: 'warning',
      category: 'budget',
      channelId: 'pocketnook_budget',
      title: 'Monthly Budget Limit Exceeded',
      body: `You have spent ${fmt(numericSpent)} (${pct}%), which is ${fmt(numericSpent - numericBudget)} over your ${fmt(numericBudget)} budget.`,
      route: { tab: 'reports', reportsTab: 'overview' },
      actionText: 'View Spending',
      cooldownMs: 24 * 60 * 60 * 1000,
      systemNotify: true
    });
  } else if (pct >= 80 && pct < 100 && prefs.notify80) {
    await emitNotification({
      eventKey: `budget-warning-80-${monthKey}`,
      type: 'warning',
      category: 'budget',
      channelId: 'pocketnook_budget',
      title: 'Spending Reached 80% of Budget',
      body: `You have spent ${fmt(numericSpent)} (${pct}%) of your ${fmt(numericBudget)} monthly budget.`,
      route: { tab: 'reports', reportsTab: 'overview' },
      actionText: 'Review Budget',
      cooldownMs: 24 * 60 * 60 * 1000,
      systemNotify: true
    });
  }
}

export async function evaluateSyncAlert({ pendingCount = 0, isOnline = true } = {}) {
  const prefs = getPreferences();
  if (!prefs.syncAlerts || pendingCount <= 0) return;

  const dayKey = getLocalDateKey();
  await emitNotification({
    eventKey: `pending-sync-${dayKey}-${pendingCount > 0 ? 'has' : 'none'}`,
    type: 'info',
    category: 'sync',
    channelId: 'pocketnook_sync_backup',
    title: `${pendingCount} Expense${pendingCount === 1 ? '' : 's'} Pending Sync`,
    body: isOnline
      ? 'Tap to open Settings and synchronize your pending offline / Google Sheets changes.'
      : 'Changes are safely queued offline and will sync automatically when you are back online.',
    route: { tab: 'settings', section: 'data' },
    actionText: 'Open Sync & Backup',
    cooldownMs: 6 * 60 * 60 * 1000,
    systemNotify: true
  });
}

export function recordBackupCompleted() {
  if (!isBrowser()) return;
  try {
    localStorage.setItem(getStorageKey(LAST_BACKUP_PREFIX), String(Date.now()));
  } catch {}
}

export async function evaluateBackupReminder() {
  const prefs = getPreferences();
  if (!prefs.backupReminders || !isBrowser()) return;

  const lastBackupRaw = localStorage.getItem(getStorageKey(LAST_BACKUP_PREFIX));
  if (!lastBackupRaw) {
    // Initialize baseline without nagging immediately on first install
    recordBackupCompleted();
    return;
  }

  const lastBackupAt = Number(lastBackupRaw) || 0;
  const daysSince = (Date.now() - lastBackupAt) / (1000 * 60 * 60 * 24);
  if (daysSince < 14) return;

  const weekKey = getLocalDateKey();
  await emitNotification({
    eventKey: `backup-reminder-${weekKey}`,
    type: 'reminder',
    category: 'backup',
    channelId: 'pocketnook_sync_backup',
    title: 'Time for a PocketNook Backup',
    body: `It has been ${Math.floor(daysSince)} days since your last export. Download a JSON or Excel backup to keep your records safe.`,
    route: { tab: 'settings', section: 'data' },
    actionText: 'Backup Now',
    cooldownMs: 7 * 24 * 60 * 60 * 1000,
    systemNotify: true
  });
}

// ---------------------------------------------------------------------------
// Scheduled Reminders (Android LocalNotifications — Inexact, Battery-Friendly)
// ---------------------------------------------------------------------------

function parseTimeHHMM(timeStr = '20:00') {
  const [hRaw, mRaw] = String(timeStr || '20:00').split(':');
  const hour = Math.min(23, Math.max(0, parseInt(hRaw, 10) || 20));
  const minute = Math.min(59, Math.max(0, parseInt(mRaw, 10) || 0));
  return { hour, minute };
}

export async function syncSchedules() {
  const native = getNativeLocalNotifications();
  if (!native || typeof native.schedule !== 'function') return;

  const prefs = getPreferences();
  const perm = await getPermissionStatus();

  // Always clear previously managed scheduled IDs before rescheduling
  try {
    const pendingRes = typeof native.getPending === 'function' ? await native.getPending() : { notifications: [] };
    const managedIds = (pendingRes?.notifications || [])
      .map((n) => n.id)
      .filter((id) => (
        id === SCHEDULE_IDS.DAILY_REMINDER ||
        (id >= SCHEDULE_IDS.DAILY_REMINDER_BASE && id < SCHEDULE_IDS.DAILY_REMINDER_BASE + DAILY_REMINDER_WINDOW_DAYS) ||
        id === SCHEDULE_IDS.WEEKLY_SUMMARY ||
        id === SCHEDULE_IDS.BACKUP_REMINDER ||
        (id >= SCHEDULE_IDS.CUSTOM_BASE && id < SCHEDULE_IDS.CUSTOM_BASE + 500)
      ));

    if (managedIds.length > 0 && typeof native.cancel === 'function') {
      await native.cancel({ notifications: managedIds.map((id) => ({ id })) });
    }
  } catch (err) {
    console.warn('[NotificationService] Cancel pending schedules warning:', err);
  }

  if (!prefs.systemEnabled || perm.state !== 'granted') return;

  await ensureAndroidChannels();

  const toSchedule = [];

  if (prefs.dailyReminder) {
    const { hour, minute } = parseTimeHHMM(prefs.dailyReminderTime);
    const now = new Date();
    const skipToday = hasLoggedOrReviewedToday();

    for (let offset = 0; offset < DAILY_REMINDER_WINDOW_DAYS; offset += 1) {
      if (offset === 0 && skipToday) continue;
      const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hour, minute, 0, 0);
      if (target.getTime() <= now.getTime() + 15000) continue;

      toSchedule.push({
        id: offset === 0 ? SCHEDULE_IDS.DAILY_REMINDER : SCHEDULE_IDS.DAILY_REMINDER_BASE + offset,
        title: 'Log Today’s Expenses',
        body: 'Take 10 seconds to record today’s spending in PocketNook.',
        channelId: 'pocketnook_reminders',
        smallIcon: 'ic_stat_pocketnook',
        iconColor: '#1D72B8',
        schedule: {
          at: target,
          allowWhileIdle: true
        },
        extra: { route: { action: 'daily-checkin' } }
      });
    }
  }

  if (prefs.weeklySummary) {
    toSchedule.push({
      id: SCHEDULE_IDS.WEEKLY_SUMMARY,
      title: 'Weekly Spending Summary Ready',
      body: 'Check your category breakdown and weekly spending pace in Insights.',
      channelId: 'pocketnook_summaries',
      smallIcon: 'ic_stat_pocketnook',
      iconColor: '#1D72B8',
      schedule: {
        on: { weekday: 1, hour: 19, minute: 0 }, // Sunday 7:00 PM
        repeats: true,
        allowWhileIdle: true
      },
      extra: { route: { action: 'weekly-recap' } }
    });
  }

  if (prefs.backupReminders) {
    toSchedule.push({
      id: SCHEDULE_IDS.BACKUP_REMINDER,
      title: 'Keep Your Expense Vault Backed Up',
      body: 'Export a quick JSON or Excel backup from Settings → Data & Backup.',
      channelId: 'pocketnook_sync_backup',
      smallIcon: 'ic_stat_pocketnook',
      iconColor: '#1D72B8',
      schedule: {
        on: { day: 1, hour: 11, minute: 0 }, // Monthly 1st at 11:00 AM
        repeats: true,
        allowWhileIdle: true
      },
      extra: { route: { tab: 'settings', section: 'data' } }
    });
  }

  const customList = Array.isArray(prefs.customReminders) ? prefs.customReminders : [];
  customList.forEach((rem, idx) => {
    if (!rem || rem.enabled === false || !rem.title) return;
    const { hour, minute } = parseTimeHHMM(rem.time || '09:00');
    const id = SCHEDULE_IDS.CUSTOM_BASE + idx;

    let scheduleObj = { on: { hour, minute }, repeats: true, allowWhileIdle: true };
    if (rem.frequency === 'weekly') {
      scheduleObj = { on: { weekday: Number(rem.weekday) || 2, hour, minute }, repeats: true, allowWhileIdle: true };
    } else if (rem.frequency === 'once' && rem.date) {
      const target = new Date(`${rem.date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`);
      if (!Number.isNaN(target.getTime()) && target.getTime() > Date.now()) {
        scheduleObj = { at: target, allowWhileIdle: true };
      } else {
        return; // Skip past one-time reminder
      }
    }

    toSchedule.push({
      id,
      title: rem.title,
      body: rem.body || 'PocketNook custom reminder',
      channelId: 'pocketnook_reminders',
      smallIcon: 'ic_stat_pocketnook',
      iconColor: '#1D72B8',
      schedule: scheduleObj,
      extra: { route: { tab: 'home' } }
    });
  });

  if (toSchedule.length > 0) {
    try {
      await native.schedule({ notifications: toSchedule });
    } catch (err) {
      console.warn('[NotificationService] Failed to schedule reminders:', err);
    }
  }
}

// ---------------------------------------------------------------------------
// Initialization & Tap Navigation
// ---------------------------------------------------------------------------

export function registerTapHandler(handler) {
  tapHandler = handler;
}

export function handleNotificationTap(notification) {
  if (!notification) return;
  if (notification.id) {
    markAsRead(notification.id);
  }
  const route = notification.route || notification.extra?.route || { tab: 'home' };
  if (typeof tapHandler === 'function') {
    tapHandler(route, notification);
  }
}

export async function initializeNotifications() {
  const native = getNativeLocalNotifications();
  if (native) {
    await ensureAndroidChannels();

    if (!nativeListenersRegistered && typeof native.addListener === 'function') {
      nativeListenersRegistered = true;
      try {
        await native.addListener('localNotificationActionPerformed', (event) => {
          const notif = event?.notification;
          if (!notif) return;
          handleNotificationTap({
            id: notif.extra?.notificationId,
            route: notif.extra?.route || { tab: 'home' },
            title: notif.title,
            body: notif.body
          });
        });

        await native.addListener('localNotificationReceived', (notif) => {
          // Ensure scheduled reminders that fire while foregrounded also appear once in-app
          if (!notif?.title) return;
          const isDailyReminder = notif.id === SCHEDULE_IDS.DAILY_REMINDER ||
            (notif.id >= SCHEDULE_IDS.DAILY_REMINDER_BASE && notif.id < SCHEDULE_IDS.DAILY_REMINDER_BASE + DAILY_REMINDER_WINDOW_DAYS);
          if (isDailyReminder && hasLoggedOrReviewedToday()) {
            return;
          }
          const eventKey = notif.extra?.notificationId || `sys_${notif.id}_${getLocalDateKey()}`;
          emitNotification({
            eventKey,
            type: 'reminder',
            category: 'reminders',
            channelId: notif.channelId || 'pocketnook_reminders',
            title: notif.title,
            body: notif.body || '',
            route: notif.extra?.route || { tab: 'home' },
            systemNotify: false // Already delivered by OS
          }).catch(() => {});
        });
      } catch (err) {
        console.warn('[NotificationService] Failed to attach native listeners:', err);
      }
    }
  }

  if (typeof window !== 'undefined' && !window.__pnNotifTxListenerAttached) {
    window.__pnNotifTxListenerAttached = true;
    const resync = () => {
      syncSchedules().catch(() => {});
    };
    window.addEventListener('expense_tracker_updated', resync);
    window.addEventListener('expense_tracker_daily_checkin_updated', resync);
  }

  await syncSchedules();
  notifySubscribers();
}

export async function sendTestNotification() {
  let perm = await getPermissionStatus();
  if (perm.state === 'prompt') {
    const req = await requestSystemPermission();
    perm = { ...perm, ...req };
  }

  const native = getNativeLocalNotifications();
  const id = Math.floor(Date.now() % 1000000000) + 9000;
  if (native && typeof native.schedule === 'function') {
    if (perm.state !== 'granted') {
      return { ok: false, state: perm.state };
    }
    await ensureAndroidChannels();
    await native.schedule({
      notifications: [
        {
          id,
          title: 'PocketNook Test Notification',
          body: 'System notifications are working! Tap to open Add Expense.',
          channelId: 'pocketnook_reminders',
          smallIcon: 'ic_stat_pocketnook',
          iconColor: '#1D72B8',
          schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
          extra: { route: { action: 'add-expense' } }
        }
      ]
    });
    await emitNotification({
      eventKey: `test-notif-${Date.now()}`,
      type: 'reminder',
      category: 'reminders',
      channelId: 'pocketnook_reminders',
      title: 'PocketNook Test Notification',
      body: 'System notifications are working! Tap to open Add Expense.',
      route: { action: 'add-expense' },
      actionText: 'Add Expense',
      systemNotify: false
    });
    return { ok: true, state: 'granted' };
  }

  await emitNotification({
    eventKey: `test-notif-${Date.now()}`,
    type: 'reminder',
    category: 'reminders',
    channelId: 'pocketnook_reminders',
    title: 'PocketNook Test Notification',
    body: perm.state === 'granted'
      ? 'System and in-app notifications are working!'
      : 'In-app Notification Centre is working!',
    route: { action: 'add-expense' },
    actionText: 'Add Expense',
    systemNotify: perm.state === 'granted'
  });
  return { ok: true, state: perm.state };
}

const notificationService = {
  ANDROID_CHANNELS,
  DEFAULT_NOTIFICATION_PREFS,
  isNativeAndroid,
  getPreferences,
  savePreferences,
  getPermissionStatus,
  requestSystemPermission,
  ensureAndroidChannels,
  getNotifications,
  getUnreadCount,
  getSnapshot,
  subscribe,
  markAsRead,
  markAllAsRead,
  dismissNotification,
  clearAllNotifications,
  emitNotification,
  recordAppUpdateIfNeeded,
  evaluateBudgetAlerts,
  evaluateSyncAlert,
  recordBackupCompleted,
  evaluateBackupReminder,
  syncSchedules,
  registerTapHandler,
  handleNotificationTap,
  initializeNotifications,
  sendTestNotification
};

export default notificationService;

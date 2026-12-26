import { Capacitor, registerPlugin } from '@capacitor/core';
import { getCurrentUserId } from './api.js';
import { parseSmsBatch, markSmsBatchImported } from './smsInboxScannerService.js';

const AutoCapture = registerPlugin('AutoCapture');
const MODE_KEY_PREFIX = 'pn_auto_capture_mode';

let processingInFlight = null;

export function isAutoCaptureSupported() {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

export async function isNotificationAccessEnabled() {
  if (!isAutoCaptureSupported()) return false;
  try {
    const res = await AutoCapture.isNotificationAccessEnabled();
    return Boolean(res?.enabled);
  } catch {
    return false;
  }
}

export async function openNotificationAccessSettings() {
  if (!isAutoCaptureSupported()) return;
  await AutoCapture.openNotificationAccessSettings();
}

export function getAutoCaptureMode(userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return 'auto_log';
  try {
    const val = localStorage.getItem(`${MODE_KEY_PREFIX}_${userId || 'guest'}`);
    return val === 'review' ? 'review' : 'auto_log';
  } catch {
    return 'auto_log';
  }
}

export function setAutoCaptureMode(mode, userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${MODE_KEY_PREFIX}_${userId || 'guest'}`, mode === 'review' ? 'review' : 'auto_log');
  } catch {}
}

export async function getRawPendingCaptures() {
  if (!isAutoCaptureSupported()) return [];
  try {
    const res = await AutoCapture.getPendingCaptures();
    return Array.isArray(res?.captures) ? res.captures : [];
  } catch {
    return [];
  }
}

export async function clearNativeCaptures(ids = []) {
  if (!isAutoCaptureSupported()) return;
  try {
    await AutoCapture.clearCaptures({ ids });
  } catch {}
}

export async function fetchParsedPendingCaptures(existingTransactions = [], userId = getCurrentUserId()) {
  const raw = await getRawPendingCaptures();
  if (raw.length === 0) return { rawCount: 0, items: [] };
  const items = parseSmsBatch(raw, existingTransactions, userId);
  return { rawCount: raw.length, items, rawIds: raw.map((r) => r.id).filter(Boolean) };
}

/**
 * Automatically logs captured bank/UPI notification expenses when mode === 'auto_log'.
 * Safe against concurrent invocations via processingInFlight lock.
 */
export async function processPendingAutoCaptures({
  existingTransactions = [],
  onSaveTransaction,
  userId = getCurrentUserId()
} = {}) {
  if (!isAutoCaptureSupported() || !onSaveTransaction) {
    return { addedCount: 0, skippedDuplicates: 0, pendingReviewCount: 0 };
  }
  if (processingInFlight) return processingInFlight;

  processingInFlight = (async () => {
    const enabled = await isNotificationAccessEnabled();
    if (!enabled) return { addedCount: 0, skippedDuplicates: 0, pendingReviewCount: 0 };

    const { rawCount, items, rawIds } = await fetchParsedPendingCaptures(existingTransactions, userId);
    if (rawCount === 0) return { addedCount: 0, skippedDuplicates: 0, pendingReviewCount: 0 };

    const mode = getAutoCaptureMode(userId);
    const freshItems = items.filter((i) => !i.alreadyAdded && Number(i.amount) > 0);
    const skippedDuplicates = items.length - freshItems.length;

    if (mode === 'review') {
      return { addedCount: 0, skippedDuplicates, pendingReviewCount: freshItems.length };
    }

    let addedCount = 0;
    const importedFingerprints = [];

    for (const item of freshItems) {
      await onSaveTransaction({
        amount: Number(item.amount),
        description: (item.description || item.category || 'Auto-Captured Expense').trim(),
        category: item.category || 'Miscellaneous',
        payment_mode: item.payment_mode || 'UPI',
        date: item.date || new Date().toISOString().slice(0, 10),
        type: item.type || 'expense',
        is_refund: Boolean(item.is_refund),
        skipCelebration: true,
        notes: 'Auto-added from SMS/UPI Notification'
      });
      addedCount += 1;
      importedFingerprints.push(item.fingerprint);
    }

    if (importedFingerprints.length > 0) {
      markSmsBatchImported(importedFingerprints, userId);
    }
    if (rawIds && rawIds.length > 0) {
      await clearNativeCaptures(rawIds);
    }

    return { addedCount, skippedDuplicates, pendingReviewCount: 0 };
  })().finally(() => {
    processingInFlight = null;
  });

  return processingInFlight;
}

export function subscribeToAutoCapture(callback) {
  if (!isAutoCaptureSupported() || typeof callback !== 'function') return () => {};
  let handle = null;
  try {
    Promise.resolve(AutoCapture.addListener('autoCaptureReceived', callback))
      .then((h) => {
        handle = h;
      })
      .catch(() => {});
  } catch {}
  return () => {
    if (handle && typeof handle.remove === 'function') {
      try { handle.remove(); } catch {}
    }
  };
}

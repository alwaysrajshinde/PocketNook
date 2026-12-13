/**
 * Recurring Expenses & Subscriptions Service
 * 100% Client-Side Engine - Zero Server / Cron Cost (₹0 Budget Compliant)
 *
 * Provides:
 * - Persistent subscription registry in localStorage
 * - Deterministic billing cycle calculation (Weekly, Monthly, Yearly)
 * - Monthly burn-rate calculation for overview and budget tracking
 * - Advance renewal alerts for bills due within 7 days
 * - 1-Click reconciliation and instant ledger logging
 */

import { createTransaction, getCurrentUserId, updateSettings } from './api.js';

const STORAGE_KEY = 'expense_tracker_recurring_subs';

function getScopedRecurringKey(userId = getCurrentUserId()) {
  return `${STORAGE_KEY}_${userId || 'guest'}`;
}

function getScopedRecurringTsKey(userId = getCurrentUserId()) {
  return `${STORAGE_KEY}_ts_${userId || 'guest'}`;
}

function persistRecurringSubscriptions(updated, userId = getCurrentUserId()) {
  try {
    const now = Date.now();
    const payload = JSON.stringify(updated);
    localStorage.setItem(getScopedRecurringKey(userId), payload);
    localStorage.setItem(getScopedRecurringTsKey(userId), String(now));
    localStorage.setItem(STORAGE_KEY, payload);
    window.dispatchEvent(new CustomEvent('recurring_subscriptions_updated', { detail: { subscriptions: updated } }));
    updateSettings({
      recurring_subs_json: payload,
      recurring_subs_updated_at: String(now)
    }).catch(() => {});
  } catch (e) {
    console.error('Failed to persist recurring subscriptions:', e);
  }
}

// Initial starter templates for first-time users
const DEFAULT_SAMPLE_SUBSCRIPTIONS = [
  {
    id: 'sub_netflix_starter',
    name: 'Netflix Premium',
    amount: 499,
    category: 'Entertainment',
    frequency: 'monthly',
    billingDay: 15,
    paymentMethod: 'UPI',
    status: 'active',
    reminderDays: 7,
    notes: '4K Ultra HD streaming plan',
    createdAt: new Date().toISOString()
  },
  {
    id: 'sub_broadband_starter',
    name: 'Airtel Xstream Fiber',
    amount: 825,
    category: 'Utilities',
    frequency: 'monthly',
    billingDay: 5,
    paymentMethod: 'Net Banking',
    status: 'active',
    reminderDays: 5,
    notes: '200 Mbps unlimited home broadband',
    createdAt: new Date().toISOString()
  },
  {
    id: 'sub_amazon_prime_starter',
    name: 'Amazon Prime Annual',
    amount: 1499,
    category: 'Shopping',
    frequency: 'yearly',
    billingDay: 20,
    paymentMethod: 'Credit Card',
    status: 'active',
    reminderDays: 7,
    notes: 'Fast delivery & Prime Video streaming',
    createdAt: new Date().toISOString()
  }
];

function toLocalISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalISODate(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const parts = iso.slice(0, 10).split('-').map((v) => parseInt(v, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

/**
 * Calculates the next due date based on frequency and billing day
 * @param {string} frequency - 'weekly' | 'monthly' | 'yearly'
 * @param {number} billingDay - Day of month (1-31) or day of week (1-7)
 * @param {Date} [fromDate=new Date()]
 * @returns {string} ISO Date string YYYY-MM-DD
 */
export function calculateNextDueDate(frequency = 'monthly', billingDay = 1, fromDate = new Date()) {
  const base = new Date(fromDate);
  base.setHours(0, 0, 0, 0);

  const targetDay = Math.min(31, Math.max(1, parseInt(billingDay, 10) || 1));

  if (frequency === 'weekly') {
    // Next occurrence of specific day of week (1 = Monday, 7 = Sunday)
    const currentDay = base.getDay() || 7;
    let diff = targetDay - currentDay;
    if (diff <= 0) diff += 7;
    const next = new Date(base);
    next.setDate(base.getDate() + diff);
    return toLocalISODate(next);
  }

  if (frequency === 'yearly') {
    const year = base.getFullYear();
    const month = base.getMonth(); // same month as base
    let candidate = new Date(year, month, targetDay);
    if (candidate <= base) {
      candidate = new Date(year + 1, month, targetDay);
    }
    return toLocalISODate(candidate);
  }

  // Default: Monthly
  let year = base.getFullYear();
  let month = base.getMonth();

  // Clamp target day to last day of this month
  const daysInCurrentMonth = new Date(year, month + 1, 0).getDate();
  const clampedDayCurrent = Math.min(targetDay, daysInCurrentMonth);
  let candidate = new Date(year, month, clampedDayCurrent);

  if (candidate <= base) {
    // Advance to next month
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
    const daysInNextMonth = new Date(year, month + 1, 0).getDate();
    const clampedDayNext = Math.min(targetDay, daysInNextMonth);
    candidate = new Date(year, month, clampedDayNext);
  }

  return toLocalISODate(candidate);
}

/**
 * Retrieves all recurring subscriptions from localStorage
 * Initializes starter templates if completely uninitialized
 * @returns {Array<object>}
 */
export function getRecurringSubscriptions(userId = getCurrentUserId()) {
  if (typeof window === 'undefined') return [];
  try {
    const scopedRaw = localStorage.getItem(getScopedRecurringKey(userId));
    const raw = scopedRaw || localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Seed with sample templates
      const seeded = DEFAULT_SAMPLE_SUBSCRIPTIONS.map(sub => ({
        ...sub,
        nextDueDate: calculateNextDueDate(sub.frequency, sub.billingDay)
      }));
      localStorage.setItem(getScopedRecurringKey(userId), JSON.stringify(seeded));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Failed to load recurring subscriptions:', e);
    return [];
  }
}

export function hydrateRecurringFromSettings(settings = {}, userId = getCurrentUserId()) {
  if (!settings?.recurring_subs_json || typeof localStorage === 'undefined') return;
  try {
    const cloudSubs = JSON.parse(settings.recurring_subs_json);
    if (!Array.isArray(cloudSubs)) return;
    const key = getScopedRecurringKey(userId);
    const tsKey = getScopedRecurringTsKey(userId);
    const scopedRaw = localStorage.getItem(key);
    const localTs = Number(localStorage.getItem(tsKey) || 0);
    const cloudTs = Number(settings.recurring_subs_updated_at || 0);

    let isUntouchedStarter = !scopedRaw;
    if (scopedRaw) {
      const localList = JSON.parse(scopedRaw);
      const starterIds = new Set(DEFAULT_SAMPLE_SUBSCRIPTIONS.map((s) => s.id));
      isUntouchedStarter = Array.isArray(localList) && localList.length <= 3 && localList.every((s) => starterIds.has(s.id));
    }

    if (isUntouchedStarter || cloudTs > localTs || (cloudTs === 0 && localTs === 0)) {
      const payload = JSON.stringify(cloudSubs);
      localStorage.setItem(key, payload);
      if (cloudTs > 0) localStorage.setItem(tsKey, String(cloudTs));
      localStorage.setItem(STORAGE_KEY, payload);
      window.dispatchEvent(new CustomEvent('recurring_subscriptions_updated', { detail: { subscriptions: cloudSubs } }));
    } else if (localTs > cloudTs && scopedRaw) {
      updateSettings({
        recurring_subs_json: scopedRaw,
        recurring_subs_updated_at: String(localTs)
      }).catch(() => {});
    }
  } catch (e) {}
}

/**
 * Saves or updates a subscription in localStorage
 * @param {object} subscription
 * @returns {Array<object>} Updated list
 */
export function saveRecurringSubscription(subscription) {
  const current = getRecurringSubscriptions();
  const now = new Date().toISOString();

  const nextDueDate = subscription.nextDueDate || calculateNextDueDate(
    subscription.frequency || 'monthly',
    subscription.billingDay || 1
  );

  let updated;
  if (subscription.id && current.some(s => s.id === subscription.id)) {
    updated = current.map(s => (s.id === subscription.id ? {
      ...s,
      ...subscription,
      nextDueDate,
      updatedAt: now
    } : s));
  } else {
    const newSub = {
      ...subscription,
      id: subscription.id || `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      status: subscription.status || 'active',
      nextDueDate,
      createdAt: now,
      updatedAt: now
    };
    updated = [newSub, ...current];
  }

  persistRecurringSubscriptions(updated);
  return updated;
}

/**
 * Deletes a subscription by ID
 * @param {string} id
 * @returns {Array<object>} Updated list
 */
export function deleteRecurringSubscription(id) {
  const current = getRecurringSubscriptions();
  const updated = current.filter(s => s.id !== id);
  persistRecurringSubscriptions(updated);
  return updated;
}

/**
 * Toggles subscription active/paused status
 * @param {string} id
 * @returns {Array<object>} Updated list
 */
export function toggleSubscriptionStatus(id) {
  const current = getRecurringSubscriptions();
  const updated = current.map(s => {
    if (s.id === id) {
      const nextStatus = s.status === 'paused' ? 'active' : 'paused';
      return {
        ...s,
        status: nextStatus,
        nextDueDate: nextStatus === 'active' ? calculateNextDueDate(s.frequency, s.billingDay) : s.nextDueDate,
        updatedAt: new Date().toISOString()
      };
    }
    return s;
  });

  persistRecurringSubscriptions(updated);
  return updated;
}

/**
 * Calculates total monthly burn-rate and annual commitment
 * @param {Array<object>} [subscriptions]
 * @returns {{ monthlyTotal: number, yearlyTotal: number, activeCount: number, pausedCount: number }}
 */
export function calculateMonthlyBurnRate(subscriptions = null) {
  const list = subscriptions || getRecurringSubscriptions();
  let monthlyTotal = 0;
  let activeCount = 0;
  let pausedCount = 0;

  list.forEach(sub => {
    if (sub.status === 'paused') {
      pausedCount += 1;
      return;
    }
    activeCount += 1;
    const amount = Number(sub.amount) || 0;
    if (sub.frequency === 'yearly') {
      monthlyTotal += amount / 12;
    } else if (sub.frequency === 'weekly') {
      monthlyTotal += amount * 4.333; // Average weeks per month
    } else {
      // Monthly
      monthlyTotal += amount;
    }
  });

  const roundedMonthly = Math.round(monthlyTotal);
  return {
    monthlyTotal: roundedMonthly,
    yearlyTotal: Math.round(roundedMonthly * 12),
    activeCount,
    pausedCount
  };
}

/**
 * Finds all active subscriptions renewing within a threshold of days
 * @param {Array<object>} [subscriptions]
 * @param {number} [withinDays=7]
 * @returns {Array<object>}
 */
export function getUpcomingRenewals(subscriptions = null, withinDays = 7) {
  const list = subscriptions || getRecurringSubscriptions();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return list
    .filter(s => s.status === 'active' && s.nextDueDate)
    .map(sub => {
      const dueDate = parseLocalISODate(sub.nextDueDate) || new Date(sub.nextDueDate);
      dueDate.setHours(0, 0, 0, 0);
      const diffMs = dueDate.getTime() - today.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      return {
        ...sub,
        daysRemaining: diffDays,
        isOverdue: diffDays < 0,
        isDueToday: diffDays === 0
      };
    })
    .filter(item => item.daysRemaining >= 0 && item.daysRemaining <= withinDays)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * Records a recurring subscription as a real expense transaction and advances its nextDueDate
 * @param {object} subscription
 * @param {string} [customDate]
 * @returns {Promise<object>} Created transaction
 */
const IN_FLIGHT_BILL_PAYMENTS = new Map();

export async function recordBillPaymentAsExpense(subscription, customDate = null) {
  const billKey = String(subscription?.id || subscription?.name || 'bill');
  if (IN_FLIGHT_BILL_PAYMENTS.has(billKey)) {
    return IN_FLIGHT_BILL_PAYMENTS.get(billKey);
  }

  const run = (async () => {
    const txDate = customDate || toLocalISODate(new Date());
    const txData = {
      description: `${subscription.name} (Recurring)`,
      amount: Number(subscription.amount),
      category: subscription.category || 'Subscription',
      payment_method: subscription.paymentMethod || 'UPI',
      type: 'expense',
      date: txDate,
      notes: `Recurring ${subscription.frequency} bill logged. Next cycle auto-calculated.`
    };

    const createdTx = await createTransaction(txData);

    // Advance from whichever is later: today or the current nextDueDate, so paying early moves to the next cycle
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const currentDue = parseLocalISODate(subscription.nextDueDate);
    const baseDate = currentDue && currentDue > today ? currentDue : today;

    const advancedDate = calculateNextDueDate(
      subscription.frequency || 'monthly',
      subscription.billingDay || 1,
      baseDate
    );

    saveRecurringSubscription({
      ...subscription,
      lastPaidDate: txDate,
      nextDueDate: advancedDate
    });

    return createdTx;
  })().finally(() => {
    IN_FLIGHT_BILL_PAYMENTS.delete(billKey);
  });

  IN_FLIGHT_BILL_PAYMENTS.set(billKey, run);
  return run;
}

const DISMISSED_PATTERNS_KEY = 'expense_tracker_dismissed_recurring_patterns';

export function getDismissedRecurringPatterns() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(DISMISSED_PATTERNS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function dismissRecurringPattern(patternKey) {
  if (!patternKey || typeof localStorage === 'undefined') return;
  const current = getDismissedRecurringPatterns();
  if (!current.includes(patternKey)) {
    localStorage.setItem(DISMISSED_PATTERNS_KEY, JSON.stringify([...current, patternKey]));
  }
}

/**
 * Scans transaction history locally for repeated expenses (weekly/monthly cadence)
 * without ever auto-creating transactions.
 */
export function detectRecurringPatterns(transactions = [], existingSubscriptions = []) {
  if (!Array.isArray(transactions) || transactions.length < 2) return [];

  const existingNames = new Set(
    (existingSubscriptions || []).map((s) => String(s.name || '').toLowerCase().trim())
  );
  const dismissed = new Set(getDismissedRecurringPatterns());

  const groups = new Map();
  transactions.forEach((tx) => {
    if (!tx || tx.is_refund || tx.type === 'refund' || tx.type === 'income') return;
    const amt = Math.abs(parseFloat(tx.amount) || 0);
    const name = String(tx.description || '').trim();
    const dateStr = String(tx.date || '').slice(0, 10);
    if (!name || amt <= 0 || !dateStr) return;

    const key = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    if (key.length < 2 || existingNames.has(key) || dismissed.has(key)) return;

    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ tx, amt, name, dateStr, ts: new Date(`${dateStr}T00:00:00`).getTime() });
  });

  const suggestions = [];
  for (const [key, items] of groups.entries()) {
    const sorted = items.filter((i) => !Number.isNaN(i.ts)).sort((a, b) => a.ts - b.ts);
    if (sorted.length < 2) continue;

    // Check amount consistency (±15% of median)
    const amounts = sorted.map((i) => i.amt).sort((a, b) => a - b);
    const medianAmt = amounts[Math.floor(amounts.length / 2)];
    const consistentAmt = sorted.every((i) => Math.abs(i.amt - medianAmt) / medianAmt <= 0.15);
    if (!consistentAmt) continue;

    // Check interval cadence
    const intervals = [];
    for (let i = 1; i < sorted.length; i += 1) {
      const diffDays = Math.round((sorted[i].ts - sorted[i - 1].ts) / (1000 * 60 * 60 * 24));
      if (diffDays > 0) intervals.push(diffDays);
    }
    if (intervals.length === 0) continue;

    const avgInterval = intervals.reduce((s, d) => s + d, 0) / intervals.length;
    let frequency = null;
    if (avgInterval >= 5 && avgInterval <= 9) frequency = 'weekly';
    else if (avgInterval >= 25 && avgInterval <= 35) frequency = 'monthly';
    if (!frequency) continue;

    const latest = sorted[sorted.length - 1];
    const billingDay = new Date(latest.ts).getDate();
    suggestions.push({
      patternKey: key,
      name: latest.name,
      amount: Math.round(medianAmt),
      category: latest.tx.category || 'Utilities',
      paymentMethod: latest.tx.payment_mode || 'UPI',
      frequency,
      billingDay,
      occurrences: sorted.length,
      lastDate: latest.dateStr
    });
  }

  return suggestions.slice(0, 5);
}

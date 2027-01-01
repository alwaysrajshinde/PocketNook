/**
 * Habit, Recap, Calendar, Insights & Forecast Analytics Service
 *
 * Pure local computations over PocketNook's existing transaction data.
 * Rules:
 *  - Never modifies actual financial totals or creates fake ₹0 transactions.
 *  - Clearly separates estimates/forecasts from actuals.
 *  - Enforces minimum data-sufficiency guards before showing comparisons or forecasts.
 */

import { getCurrentUserId, updateSettings } from './api.js';

const REVIEWED_DATES_PREFIX = 'expense_tracker_reviewed_dates_';
const REVIEWED_DATES_TS_PREFIX = 'expense_tracker_reviewed_dates_ts_';
export const REVIEWED_DATES_EVENT = 'reviewed_dates_updated';

function isExpenseTx(tx) {
  if (!tx) return false;
  if (tx.is_transfer || tx.type === 'transfer' || tx.type === 'income') return false;
  return (parseFloat(tx.amount) || 0) !== 0;
}

function txAmount(tx) {
  if (!tx || tx.is_transfer || tx.type === 'transfer' || tx.type === 'income') return 0;
  const raw = parseFloat(tx.amount) || 0;
  if ((tx.is_refund || tx.type === 'refund') && raw > 0) return -raw;
  return raw;
}

// ---------------------------------------------------------------------------
// 1. Daily Expense Check-in (Reviewed Dates Persistence)
// ---------------------------------------------------------------------------

export function getReviewedDates(userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(`${REVIEWED_DATES_PREFIX}${userId || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function hydrateReviewedDatesFromSettings(settings = {}, userId = getCurrentUserId()) {
  if (!settings?.reviewed_dates_json || typeof localStorage === 'undefined') return;
  try {
    const cloudMap = JSON.parse(settings.reviewed_dates_json);
    if (!cloudMap || typeof cloudMap !== 'object') return;
    const key = `${REVIEWED_DATES_PREFIX}${userId || 'guest'}`;
    const tsKey = `${REVIEWED_DATES_TS_PREFIX}${userId || 'guest'}`;
    const localTs = Number(localStorage.getItem(tsKey) || 0);
    const cloudTs = Number(settings.reviewed_dates_updated_at || 0);

    if (cloudTs > localTs) {
      localStorage.setItem(key, JSON.stringify(cloudMap));
      localStorage.setItem(tsKey, String(cloudTs));
      window.dispatchEvent(new Event(REVIEWED_DATES_EVENT));
    } else {
      const localMap = getReviewedDates(userId);
      const merged = { ...cloudMap, ...localMap };
      localStorage.setItem(key, JSON.stringify(merged));
      window.dispatchEvent(new Event(REVIEWED_DATES_EVENT));
      if (localTs > cloudTs) {
        updateSettings({
          reviewed_dates_json: JSON.stringify(merged),
          reviewed_dates_updated_at: String(localTs)
        }).catch(() => {});
      }
    }
  } catch {}
}

export function markDayReviewed(dateStr, { zeroSpendConfirmed = false } = {}, userId = getCurrentUserId()) {
  if (!dateStr || typeof localStorage === 'undefined') return {};
  const map = getReviewedDates(userId);
  map[dateStr] = {
    reviewedAt: new Date().toISOString(),
    zeroSpendConfirmed: Boolean(zeroSpendConfirmed)
  };
  try {
    const now = Date.now();
    const payload = JSON.stringify(map);
    localStorage.setItem(`${REVIEWED_DATES_PREFIX}${userId || 'guest'}`, payload);
    localStorage.setItem(`${REVIEWED_DATES_TS_PREFIX}${userId || 'guest'}`, String(now));
    window.dispatchEvent(new Event(REVIEWED_DATES_EVENT));
    updateSettings({
      reviewed_dates_json: payload,
      reviewed_dates_updated_at: String(now)
    }).catch(() => {});
  } catch {}
  return map;
}

export function unmarkDayReviewed(dateStr, userId = getCurrentUserId()) {
  if (!dateStr || typeof localStorage === 'undefined') return {};
  const map = getReviewedDates(userId);
  delete map[dateStr];
  try {
    const now = Date.now();
    const payload = JSON.stringify(map);
    localStorage.setItem(`${REVIEWED_DATES_PREFIX}${userId || 'guest'}`, payload);
    localStorage.setItem(`${REVIEWED_DATES_TS_PREFIX}${userId || 'guest'}`, String(now));
    window.dispatchEvent(new Event(REVIEWED_DATES_EVENT));
    updateSettings({
      reviewed_dates_json: payload,
      reviewed_dates_updated_at: String(now)
    }).catch(() => {});
  } catch {}
  return map;
}

export function getDayCheckinSummary(transactions = [], dateStr = new Date().toISOString().slice(0, 10)) {
  const dayTxs = (transactions || []).filter((tx) => String(tx.date || '').slice(0, 10) === dateStr);
  const expenses = dayTxs.filter(isExpenseTx);
  const totalSpent = expenses.reduce((sum, tx) => sum + txAmount(tx), 0);
  const reviewedMap = getReviewedDates();
  const reviewMeta = reviewedMap[dateStr] || null;
  return {
    dateStr,
    transactions: dayTxs,
    expenseCount: expenses.length,
    totalSpent,
    isReviewed: Boolean(reviewMeta),
    reviewMeta
  };
}

// ---------------------------------------------------------------------------
// 2. Weekly Money Recap (Monday–Sunday Calendar Weeks)
// ---------------------------------------------------------------------------

import {
  getCycleDateRange,
  getCurrentCycleMonthKey,
  isDateInCycle,
  loadCycleStartDay
} from '../utils/budgetCycle';

function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMondayOfWeek(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function computeWeeklyRecap(transactions = [], referenceDate = new Date()) {
  const thisMon = getMondayOfWeek(referenceDate);
  const thisSun = new Date(thisMon);
  thisSun.setDate(thisMon.getDate() + 6);

  const prevMon = new Date(thisMon);
  prevMon.setDate(thisMon.getDate() - 7);
  const prevSun = new Date(thisMon);
  prevSun.setDate(thisMon.getDate() - 1);

  const thisStart = toISODate(thisMon);
  const thisEnd = toISODate(thisSun);
  const prevStart = toISODate(prevMon);
  const prevEnd = toISODate(prevSun);

  const expenses = (transactions || []).filter(isExpenseTx);
  const thisWeek = expenses.filter((t) => {
    const d = String(t.date || '').slice(0, 10);
    return d >= thisStart && d <= thisEnd;
  });
  const prevWeek = expenses.filter((t) => {
    const d = String(t.date || '').slice(0, 10);
    return d >= prevStart && d <= prevEnd;
  });

  const currentTotal = thisWeek.reduce((s, t) => s + txAmount(t), 0);
  const prevTotal = prevWeek.reduce((s, t) => s + txAmount(t), 0);

  const byCat = {};
  thisWeek.forEach((t) => {
    const c = t.category || 'Other';
    byCat[c] = (byCat[c] || 0) + txAmount(t);
  });
  const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const topCategory = sortedCats.length > 0
    ? {
        name: sortedCats[0][0],
        total: sortedCats[0][1],
        sharePct: currentTotal > 0 ? Math.round((sortedCats[0][1] / currentTotal) * 100) : 0
      }
    : null;

  const hasComparisonData = prevWeek.length > 0 && prevTotal > 0;
  const deltaAmount = hasComparisonData ? currentTotal - prevTotal : null;
  const deltaPct = hasComparisonData ? Math.round(((currentTotal - prevTotal) / prevTotal) * 100) : null;

  return {
    weekRange: { start: thisStart, end: thisEnd },
    prevWeekRange: { start: prevStart, end: prevEnd },
    currentTotal,
    currentCount: thisWeek.length,
    topCategory,
    categoryBreakdown: sortedCats.map(([name, total]) => ({ name, total })),
    hasComparisonData,
    prevTotal,
    prevCount: prevWeek.length,
    deltaAmount,
    deltaPct,
    insufficientReason: !hasComparisonData
      ? 'Not enough recorded activity from last week for a comparison yet.'
      : null
  };
}

// ---------------------------------------------------------------------------
// 3. Expense Activity Calendar
// ---------------------------------------------------------------------------

export function buildMonthCalendarData(transactions = [], monthStr = new Date().toISOString().slice(0, 7)) {
  const [yrStr, moStr] = monthStr.split('-');
  const year = parseInt(yrStr, 10);
  const monthIdx = parseInt(moStr, 10) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIdx, 1).getDay(); // 0=Sun
  const todayStr = toISODate(new Date());
  const reviewedMap = getReviewedDates();

  const dailyTotals = {};
  const dailyCounts = {};
  (transactions || []).forEach((tx) => {
    const d = String(tx.date || '').slice(0, 10);
    if (!d.startsWith(monthStr)) return;
    dailyCounts[d] = (dailyCounts[d] || 0) + 1;
    if (isExpenseTx(tx)) {
      dailyTotals[d] = (dailyTotals[d] || 0) + txAmount(tx);
    }
  });

  const days = [];
  for (let dayNum = 1; dayNum <= daysInMonth; dayNum += 1) {
    const dateStr = `${monthStr}-${String(dayNum).padStart(2, '0')}`;
    const txCount = dailyCounts[dateStr] || 0;
    const totalSpent = dailyTotals[dateStr] || 0;
    const isReviewed = Boolean(reviewedMap[dateStr]);
    const isFuture = dateStr > todayStr;

    let status = 'unlogged';
    if (isFuture) status = 'future';
    else if (txCount > 0) status = 'logged';
    else if (isReviewed) status = 'reviewed';

    days.push({
      dayNum,
      dateStr,
      txCount,
      totalSpent,
      isReviewed,
      isFuture,
      status
    });
  }

  return {
    monthStr,
    firstWeekday,
    daysInMonth,
    loggedDaysCount: days.filter((d) => d.txCount > 0).length,
    reviewedDaysCount: days.filter((d) => d.isReviewed).length,
    days
  };
}

// ---------------------------------------------------------------------------
// 4. Smart Spending Insights
// ---------------------------------------------------------------------------

export function computeSmartInsights(transactions = [], currentMonth = getCurrentCycleMonthKey()) {
  const cycleStartDay = loadCycleStartDay();
  const expenses = (transactions || []).filter(isExpenseTx);
  const [yr, mo] = currentMonth.split('-').map((v) => parseInt(v, 10));
  const prevDate = new Date(yr, mo - 2, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  const curTxs = expenses.filter((t) => isDateInCycle(t.date, currentMonth, cycleStartDay, t.month_key));
  const prevTxs = expenses.filter((t) => isDateInCycle(t.date, prevMonth, cycleStartDay, t.month_key));

  if (curTxs.length < 3 || prevTxs.length < 3) {
    return {
      ready: false,
      reason: 'Log expenses across at least 2 months (3+ entries each) to unlock trend insights.',
      insights: []
    };
  }

  const curByCat = {};
  const prevByCat = {};
  curTxs.forEach((t) => { curByCat[t.category || 'Other'] = (curByCat[t.category || 'Other'] || 0) + txAmount(t); });
  prevTxs.forEach((t) => { prevByCat[t.category || 'Other'] = (prevByCat[t.category || 'Other'] || 0) + txAmount(t); });

  const curTotal = curTxs.reduce((s, t) => s + txAmount(t), 0);
  const insights = [];

  // Top category share
  const sortedCur = Object.entries(curByCat).sort((a, b) => b[1] - a[1]);
  if (sortedCur.length > 0 && curTotal > 0) {
    const [topName, topAmt] = sortedCur[0];
    const pct = Math.round((topAmt / curTotal) * 100);
    insights.push({
      id: 'top_category',
      type: 'info',
      title: `${topName} leads this month`,
      detail: `${pct}% of your recorded spending (${Math.round(topAmt)}) is in ${topName}.`,
      category: topName
    });
  }

  // Category period shifts (with ₹0 baseline guard)
  sortedCur.forEach(([cat, curAmt]) => {
    const prevAmt = prevByCat[cat] || 0;
    if (prevAmt === 0 && curAmt >= 500) {
      insights.push({
        id: `new_${cat}`,
        type: 'info',
        title: `New spending in ${cat}`,
        detail: `No entries in ${cat} last month; ₹${Math.round(curAmt)} recorded this month.`,
        category: cat
      });
    } else if (prevAmt > 0) {
      const pctChange = Math.round(((curAmt - prevAmt) / prevAmt) * 100);
      if (pctChange >= 25 && curAmt - prevAmt >= 300) {
        insights.push({
          id: `spike_${cat}`,
          type: 'warning',
          title: `${cat} is up ${pctChange}%`,
          detail: `Based on recorded entries, ${cat} is ₹${Math.round(curAmt - prevAmt)} higher than last month.`,
          category: cat
        });
      } else if (pctChange <= -20 && prevAmt - curAmt >= 300) {
        insights.push({
          id: `drop_${cat}`,
          type: 'success',
          title: `${cat} is down ${Math.abs(pctChange)}%`,
          detail: `You spent ₹${Math.round(prevAmt - curAmt)} less in ${cat} compared to last month.`,
          category: cat
        });
      }
    }
  });

  // Highest spending weekday
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  curTxs.forEach((t) => {
    const dt = new Date(`${String(t.date || '').slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      weekdayTotals[dt.getDay()] += txAmount(t);
    }
  });
  const maxDayIdx = weekdayTotals.indexOf(Math.max(...weekdayTotals));
  if (weekdayTotals[maxDayIdx] > 0) {
    insights.push({
      id: 'top_weekday',
      type: 'info',
      title: `Highest spending day: ${weekdayNames[maxDayIdx]}`,
      detail: `Your largest share of this month's entries occurred on ${weekdayNames[maxDayIdx]}s.`
    });
  }

  return {
    ready: true,
    reason: null,
    insights: insights.slice(0, 4)
  };
}

// ---------------------------------------------------------------------------
// 5. Monthly Spending Forecast (Current Active Month Only)
// ---------------------------------------------------------------------------

export function computeMonthlyForecast(
  transactions = [],
  monthStr = getCurrentCycleMonthKey(),
  recurringSubscriptions = []
) {
  const cycleStartDay = loadCycleStartDay();
  const now = new Date();
  const currentMonthStr = getCurrentCycleMonthKey(cycleStartDay, now);
  if (monthStr !== currentMonthStr) {
    return { ready: false, reason: 'Forecasts apply only to the current active cycle.' };
  }

  const cycleRange = getCycleDateRange(monthStr, cycleStartDay);
  const daysInMonth = cycleRange.totalDays || 30;
  const startParts = cycleRange.start.split('-').map((v) => parseInt(v, 10));
  const startDateObj = new Date(startParts[0], startParts[1] - 1, startParts[2]);
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysElapsed = Math.max(1, Math.min(daysInMonth, Math.floor((todayMidnight - startDateObj) / 86400000) + 1));
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const monthExpenses = (transactions || []).filter(
    (t) => isExpenseTx(t) && isDateInCycle(t.date, monthStr, cycleStartDay, t.month_key)
  );

  if (daysElapsed < 5 || monthExpenses.length < 3) {
    return {
      ready: false,
      reason: 'Forecast unlocks after at least 5 days and 3+ expenses this month.'
    };
  }

  const actualSpent = monthExpenses.reduce((s, t) => s + txAmount(t), 0);

  // Separate known active monthly recurring bills from variable daily spend
  const recurringNames = new Set(
    (recurringSubscriptions || [])
      .filter((s) => s.status === 'active')
      .map((s) => String(s.name || '').toLowerCase())
  );

  let fixedSpent = 0;
  let variableSpent = 0;
  monthExpenses.forEach((t) => {
    const desc = String(t.description || '').toLowerCase();
    if (t.is_recurring || recurringNames.has(desc)) {
      fixedSpent += txAmount(t);
    } else {
      variableSpent += txAmount(t);
    }
  });

  const variableDailyPace = variableSpent / daysElapsed;
  const projectedVariableRemaining = Math.round(variableDailyPace * daysRemaining);
  const projectedTotal = Math.round(actualSpent + projectedVariableRemaining);

  return {
    ready: true,
    isEstimate: true,
    actualSpent,
    fixedSpent,
    variableDailyPace: Math.round(variableDailyPace),
    projectedTotal,
    daysElapsed,
    daysRemaining,
    explanation: `Estimate based on ₹${Math.round(variableDailyPace).toLocaleString('en-IN')}/day variable pace across ${daysElapsed} days.`
  };
}

export default {
  getReviewedDates,
  hydrateReviewedDatesFromSettings,
  markDayReviewed,
  unmarkDayReviewed,
  getDayCheckinSummary,
  computeWeeklyRecap,
  buildMonthCalendarData,
  computeSmartInsights,
  computeMonthlyForecast
};

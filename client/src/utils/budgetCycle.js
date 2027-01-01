/**
 * Custom Budget / Salary Cycle helpers.
 * Supports:
 * - '1' (default): Standard calendar month (1st to end of month)
 * - '2'..'28': Custom start day (e.g., '15' => 15th of previous month to 14th of selected month)
 * - 'last': Last day of previous month to day before last day of selected month
 */

export const BUDGET_CYCLE_KEY = 'expense_tracker_budget_cycle_start_day';
export const BUDGET_CYCLE_EVENT = 'expense_tracker_budget_cycle_changed';

function getScopedKey(userId) {
  return `${BUDGET_CYCLE_KEY}_${userId || 'guest'}`;
}

export function normalizeCycleStartDay(val) {
  if (val === 'last' || val === 'LAST') return 'last';
  const num = parseInt(val, 10);
  if (!Number.isFinite(num) || num < 1) return '1';
  if (num >= 29) return 'last';
  return String(num);
}

export function loadCycleStartDay(userId) {
  try {
    if (typeof localStorage === 'undefined') return '1';
    if (userId) {
      const scoped = localStorage.getItem(getScopedKey(userId));
      if (scoped) return normalizeCycleStartDay(scoped);
    }
    const active = localStorage.getItem(BUDGET_CYCLE_KEY);
    if (active) return normalizeCycleStartDay(active);
    const guest = localStorage.getItem(getScopedKey('guest'));
    if (guest) return normalizeCycleStartDay(guest);
  } catch (e) {}
  return '1';
}

export function saveCycleStartDayLocal(val, userId) {
  const normalized = normalizeCycleStartDay(val);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getScopedKey(userId), normalized);
      localStorage.setItem(BUDGET_CYCLE_KEY, normalized);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BUDGET_CYCLE_EVENT, { detail: { cycleStartDay: normalized } }));
    }
  } catch (e) {}
  return normalized;
}

export function hydrateCycleStartDayFromSettings(settings = {}, userId) {
  if (!settings || settings.budget_cycle_start_day === undefined || settings.budget_cycle_start_day === null) {
    return loadCycleStartDay(userId);
  }
  return saveCycleStartDayLocal(settings.budget_cycle_start_day, userId);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toYmd(y, m1to12, d) {
  return `${y}-${pad2(m1to12)}-${pad2(d)}`;
}

function shiftMonth(y, m1to12, delta) {
  const dt = new Date(y, m1to12 - 1 + delta, 1);
  return { y: dt.getFullYear(), m: dt.getMonth() + 1 };
}

function daysInCalendarMonth(y, m1to12) {
  return new Date(y, m1to12, 0).getDate();
}

export function getCycleDateRange(monthKey, cycleStartDay = loadCycleStartDay()) {
  const norm = normalizeCycleStartDay(cycleStartDay);
  const parts = String(monthKey || '').split('-');
  const now = new Date();
  const y = parseInt(parts[0], 10) || now.getFullYear();
  const m = parseInt(parts[1], 10) || (now.getMonth() + 1);
  const prev = shiftMonth(y, m, -1);
  const prevMonthKey = `${prev.y}-${pad2(prev.m)}`;
  const curMonthKey = `${y}-${pad2(m)}`;

  if (norm === '1') {
    const lastDay = daysInCalendarMonth(y, m);
    const start = toYmd(y, m, 1);
    const end = toYmd(y, m, lastDay);
    const dt = new Date(y, m - 1, 1);
    return {
      monthKey: curMonthKey,
      prevMonthKey,
      start,
      end,
      totalDays: lastDay,
      label: dt.toLocaleString('default', { month: 'long', year: 'numeric' }),
      shortLabel: dt.toLocaleString('default', { month: 'short', year: 'numeric' }),
      isCustom: false
    };
  }

  let startDate;
  let endDate;
  if (norm === 'last') {
    const prevLast = daysInCalendarMonth(prev.y, prev.m);
    const curLast = daysInCalendarMonth(y, m);
    startDate = new Date(prev.y, prev.m - 1, prevLast);
    endDate = new Date(y, m - 1, Math.max(1, curLast - 1));
  } else {
    const dayNum = parseInt(norm, 10);
    const prevMax = daysInCalendarMonth(prev.y, prev.m);
    const curMax = daysInCalendarMonth(y, m);
    startDate = new Date(prev.y, prev.m - 1, Math.min(dayNum, prevMax));
    endDate = new Date(y, m - 1, Math.min(dayNum - 1, curMax));
  }

  const start = toYmd(startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate());
  const end = toYmd(endDate.getFullYear(), endDate.getMonth() + 1, endDate.getDate());
  const totalDays = Math.max(1, Math.round((endDate - startDate) / 86400000) + 1);
  const startFmt = startDate.toLocaleDateString('default', { month: 'short', day: 'numeric' });
  const endFmt = endDate.toLocaleDateString('default', { month: 'short', day: 'numeric' });

  return {
    monthKey: curMonthKey,
    prevMonthKey,
    start,
    end,
    totalDays,
    label: `${startFmt} – ${endFmt}`,
    shortLabel: `${startFmt} – ${endFmt}`,
    isCustom: true
  };
}

export function getCurrentCycleMonthKey(cycleStartDay = loadCycleStartDay(), now = new Date()) {
  const norm = normalizeCycleStartDay(cycleStartDay);
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const curKey = `${y}-${pad2(m)}`;
  if (norm === '1') return curKey;

  const todayStr = toYmd(y, m, d);
  const curRange = getCycleDateRange(curKey, norm);
  if (todayStr >= curRange.start && todayStr <= curRange.end) {
    return curKey;
  }
  const next = shiftMonth(y, m, 1);
  return `${next.y}-${pad2(next.m)}`;
}

export function getCycleMonthKeyForDate(dateStr, cycleStartDay = loadCycleStartDay()) {
  if (!dateStr) return '';
  const norm = normalizeCycleStartDay(cycleStartDay);
  const calKey = String(dateStr).slice(0, 7);
  if (norm === '1' || !/^\d{4}-\d{2}$/.test(calKey)) return calKey;
  const [y, m, d] = String(dateStr).slice(0, 10).split('-').map((v) => parseInt(v, 10));
  if (!y || !m || !d) return calKey;
  return getCurrentCycleMonthKey(norm, new Date(y, m - 1, d));
}

export function isDateInCycle(dateStr, monthKey, cycleStartDay = loadCycleStartDay(), fallbackMonthKey = null) {
  const norm = normalizeCycleStartDay(cycleStartDay);
  if (norm === '1') {
    const mk = fallbackMonthKey || (dateStr ? String(dateStr).slice(0, 7) : '');
    return mk === monthKey;
  }
  if (!dateStr) return false;
  const { start, end } = getCycleDateRange(monthKey, norm);
  const d = String(dateStr).slice(0, 10);
  return d >= start && d <= end;
}

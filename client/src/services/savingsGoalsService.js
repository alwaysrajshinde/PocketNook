/**
 * Savings Goals Service
 *
 * Manages personal savings goals strictly separate from actual expense
 * transactions and monthly budget calculations.
 */

import { getCurrentUserId, updateSettings } from './api.js';

const GOALS_KEY_PREFIX = 'expense_tracker_savings_goals_';
const GOALS_TS_PREFIX = 'expense_tracker_savings_goals_ts_';
export const SAVINGS_GOALS_EVENT = 'savings_goals_updated';

export function loadSavingsGoals(userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${GOALS_KEY_PREFIX}${userId || 'guest'}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavingsGoals(goals = [], userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return goals;
  try {
    const now = Date.now();
    const payload = JSON.stringify(goals);
    localStorage.setItem(`${GOALS_KEY_PREFIX}${userId || 'guest'}`, payload);
    localStorage.setItem(`${GOALS_TS_PREFIX}${userId || 'guest'}`, String(now));
    window.dispatchEvent(new CustomEvent(SAVINGS_GOALS_EVENT, { detail: { goals } }));
    updateSettings({
      savings_goals_json: payload,
      savings_goals_updated_at: String(now)
    }).catch(() => {});
  } catch {}
  return goals;
}

export function hydrateSavingsGoalsFromSettings(settings = {}, userId = getCurrentUserId()) {
  if (!settings?.savings_goals_json || typeof localStorage === 'undefined') return;
  try {
    const cloudGoals = JSON.parse(settings.savings_goals_json);
    if (!Array.isArray(cloudGoals)) return;
    const key = `${GOALS_KEY_PREFIX}${userId || 'guest'}`;
    const tsKey = `${GOALS_TS_PREFIX}${userId || 'guest'}`;
    const localTs = Number(localStorage.getItem(tsKey) || 0);
    const cloudTs = Number(settings.savings_goals_updated_at || 0);
    const localGoals = loadSavingsGoals(userId);

    if (localGoals.length === 0 || cloudTs > localTs || (cloudTs === 0 && localTs === 0)) {
      localStorage.setItem(key, JSON.stringify(cloudGoals));
      if (cloudTs > 0) localStorage.setItem(tsKey, String(cloudTs));
      window.dispatchEvent(new CustomEvent(SAVINGS_GOALS_EVENT, { detail: { goals: cloudGoals } }));
    } else if (localTs > cloudTs && localGoals.length > 0) {
      updateSettings({
        savings_goals_json: JSON.stringify(localGoals),
        savings_goals_updated_at: String(localTs)
      }).catch(() => {});
    }
  } catch {}
}

export function createSavingsGoal({ title, targetAmount, savedAmount = 0, targetDate = '' }) {
  const cleanTitle = String(title || '').trim();
  const target = parseFloat(targetAmount);
  const saved = Math.max(0, parseFloat(savedAmount) || 0);
  if (!cleanTitle) throw new Error('Goal title is required');
  if (!Number.isFinite(target) || target <= 0) throw new Error('Target amount must be greater than 0');

  const goals = loadSavingsGoals();
  const newGoal = {
    id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    targetAmount: target,
    savedAmount: saved,
    targetDate: targetDate || '',
    createdAt: new Date().toISOString()
  };
  return saveSavingsGoals([newGoal, ...goals]);
}

export function updateSavingsGoal(id, patch) {
  const goals = loadSavingsGoals();
  const updated = goals.map((g) => (g.id === id ? { ...g, ...patch } : g));
  return saveSavingsGoals(updated);
}

export function addGoalContribution(id, deltaAmount) {
  const delta = parseFloat(deltaAmount);
  if (!Number.isFinite(delta) || delta === 0) return loadSavingsGoals();
  const goals = loadSavingsGoals();
  const updated = goals.map((g) => {
    if (g.id !== id) return g;
    const nextSaved = Math.max(0, (parseFloat(g.savedAmount) || 0) + delta);
    return { ...g, savedAmount: nextSaved };
  });
  return saveSavingsGoals(updated);
}

export function deleteSavingsGoal(id) {
  const goals = loadSavingsGoals().filter((g) => g.id !== id);
  return saveSavingsGoals(goals);
}

export function computeGoalProgress(goal) {
  const target = Math.max(1, parseFloat(goal?.targetAmount) || 1);
  const saved = Math.max(0, parseFloat(goal?.savedAmount) || 0);
  const pct = Math.min(100, Math.round((saved / target) * 100));
  const remaining = Math.max(0, target - saved);
  const achieved = saved >= target;

  let monthlyNeeded = null;
  if (!achieved && goal?.targetDate) {
    const targetDt = new Date(`${goal.targetDate}T00:00:00`);
    const now = new Date();
    if (!Number.isNaN(targetDt.getTime()) && targetDt > now) {
      const monthsLeft = Math.max(
        1,
        (targetDt.getFullYear() - now.getFullYear()) * 12 + (targetDt.getMonth() - now.getMonth()) + 1
      );
      monthlyNeeded = Math.ceil(remaining / monthsLeft);
    }
  }

  return { pct, remaining, achieved, monthlyNeeded };
}

export default {
  loadSavingsGoals,
  saveSavingsGoals,
  hydrateSavingsGoalsFromSettings,
  createSavingsGoal,
  updateSavingsGoal,
  addGoalContribution,
  deleteSavingsGoal,
  computeGoalProgress
};

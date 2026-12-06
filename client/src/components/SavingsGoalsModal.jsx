import React, { useState, useEffect } from 'react';
import { X, Target, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import {
  loadSavingsGoals,
  createSavingsGoal,
  addGoalContribution,
  deleteSavingsGoal,
  computeGoalProgress
} from '../services/savingsGoalsService';

const GOAL_PRESETS = ['Emergency Fund', 'New Phone', 'Vacation', 'Bike / Car'];

function getGoalEmoji(title = '') {
  const lower = String(title).toLowerCase();
  if (/emergency|rainy|medical|health|safety/.test(lower)) return '🛡️';
  if (/phone|laptop|mac|ipad|tech|watch|gadget/.test(lower)) return '📱';
  if (/vacation|trip|travel|flight|holiday|goa/.test(lower)) return '✈️';
  if (/bike|car|scooter|vehicle|ev/.test(lower)) return '🚗';
  if (/home|house|rent|furniture/.test(lower)) return '🏠';
  return '🎯';
}

function getDaysLeftLabel(targetDate) {
  if (!targetDate) return null;
  const diff = Math.ceil((new Date(targetDate).getTime() - Date.now()) / 86400000);
  if (!Number.isFinite(diff)) return null;
  if (diff < 0) return 'Target date passed';
  if (diff === 0) return 'Due today';
  return `${diff}d left`;
}

function GoalRing({ pct = 0, achieved = false }) {
  const r = 19;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = c - (clamped / 100) * c;
  return (
    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          className="text-slate-200 dark:text-white/10"
        />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className={`transition-all duration-500 ${achieved ? 'text-emerald-500' : 'text-[#1D72B8] dark:text-[#60A5FA]'}`}
        />
      </svg>
      <span className={`absolute text-[10px] font-extrabold tabular-nums ${achieved ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B1220] dark:text-white'}`}>
        {clamped}%
      </span>
    </div>
  );
}

export default function SavingsGoalsModal({
  isOpen,
  onClose,
  formatCurrency = (v) => `₹${Math.round(v)}`
}) {
  const [goals, setGoals] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [error, setError] = useState('');
  const [contribInputs, setContribInputs] = useState({});

  useEffect(() => {
    if (isOpen) {
      setGoals(loadSavingsGoals());
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCreate = (e) => {
    e.preventDefault();
    try {
      const next = createSavingsGoal({ title, targetAmount, savedAmount, targetDate });
      setGoals(next);
      setTitle('');
      setTargetAmount('');
      setSavedAmount('');
      setTargetDate('');
      setShowAdd(false);
      setError('');
    } catch (err) {
      setError(err?.message || 'Unable to save goal');
    }
  };

  const handleContribute = (goalId) => {
    const val = parseFloat(contribInputs[goalId]);
    if (!Number.isFinite(val) || val === 0) return;
    setGoals(addGoalContribution(goalId, val));
    setContribInputs((prev) => ({ ...prev, [goalId]: '' }));
  };

  const handleQuickContribute = (goalId, amount) => {
    setGoals(addGoalContribution(goalId, amount));
  };

  const totalSavedAll = goals.reduce((acc, g) => acc + (Number(g.savedAmount) || 0), 0);
  const totalTargetAll = goals.reduce((acc, g) => acc + (Number(g.targetAmount) || 0), 0);
  const overallPct = totalTargetAll > 0 ? Math.min(100, Math.round((totalSavedAll / totalTargetAll) * 100)) : 0;
  const achievedCount = goals.filter((g) => computeGoalProgress(g).achieved).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      data-testid="savings-goals-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[90vh] overflow-y-auto soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 z-10 space-y-4 border border-white/40 dark:border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
              <Target size={16} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Savings Goals</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Tracked separately from your monthly expenses</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="px-2.5 py-1.5 rounded-full bg-[#1D72B8] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={12} />
              <span>New Goal</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close savings goals"
              className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {showAdd && (
          <form onSubmit={handleCreate} className="p-4 rounded-3xl bg-white/95 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-sm space-y-3">
            {error && <div className="text-[11px] font-semibold text-rose-600">{error}</div>}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
              {GOAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTitle(preset)}
                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                    title === preset
                      ? 'bg-[#1D72B8] text-white border-[#1D72B8]'
                      : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Goal name (e.g., Emergency Fund)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="Target amount"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min="0"
                value={savedAmount}
                onChange={(e) => setSavedAmount(e.target.value)}
                placeholder="Saved so far (0)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#1D72B8] text-white text-xs font-bold cursor-pointer">
                Save Goal
              </button>
            </div>
          </form>
        )}

        {goals.length > 0 && (
          <div className="dark-matte-card rounded-2xl p-4 text-white shadow-lg space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Total Saved Across Goals</div>
                <div className="text-xl font-black text-white mt-0.5">
                  {formatCurrency(totalSavedAll)}{' '}
                  <span className="text-xs font-semibold text-slate-400">/ {formatCurrency(totalTargetAll)}</span>
                </div>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-bold text-[#93C5FD]">
                  {overallPct}% funded
                </span>
                {achievedCount > 0 && (
                  <div className="text-[10px] text-emerald-400 font-semibold mt-1">{achievedCount} achieved</div>
                )}
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D72B8] to-[#60A5FA] transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        )}

        <div className="space-y-2.5 max-h-80 overflow-y-auto">
          {goals.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white/80 dark:bg-white/5 text-center space-y-1.5">
              <Target size={26} className="mx-auto text-[#1D72B8]" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No savings goals yet</p>
              <p className="text-[11px] text-slate-500">Tap New Goal to start tracking an emergency fund or purchase target.</p>
            </div>
          ) : (
            goals.map((g) => {
              const prog = computeGoalProgress(g);
              const daysLeftLabel = getDaysLeftLabel(g.targetDate);
              return (
                <div key={g.id} className="p-4 rounded-3xl bg-white/95 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <GoalRing pct={prog.pct} achieved={prog.achieved} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                          <span aria-hidden="true">{getGoalEmoji(g.title)}</span>
                          <span className="truncate">{g.title}</span>
                          {prog.achieved && <CheckCircle2 size={13} className="text-emerald-500 shrink-0" />}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {formatCurrency(g.savedAmount)} <span className="text-slate-400">/ {formatCurrency(g.targetAmount)}</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          {daysLeftLabel && !prog.achieved && (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              {daysLeftLabel}
                            </span>
                          )}
                          {prog.monthlyNeeded && !prog.achieved && (
                            <span className="text-[10px] text-[#1D72B8] dark:text-[#93C5FD] font-bold">
                              ~{formatCurrency(prog.monthlyNeeded)}/mo
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGoals(deleteSavingsGoal(g.id))}
                      aria-label={`Delete ${g.title}`}
                      className="w-8 h-8 rounded-full hover:bg-rose-500/10 flex items-center justify-center text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Milestone Stepper */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {[25, 50, 75, 100].map((m) => {
                      const reached = prog.pct >= m;
                      return (
                        <div
                          key={m}
                          className={`text-center py-1 rounded-lg text-[10px] font-extrabold border transition-colors ${
                            reached
                              ? m === 100
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                                : 'bg-[#1D72B8]/12 border-[#1D72B8]/25 text-[#1D72B8] dark:text-[#93C5FD]'
                              : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/5 text-slate-400'
                          }`}
                        >
                          {m}%
                        </div>
                      );
                    })}
                  </div>

                  {!prog.achieved && (
                    <div className="flex items-center gap-1.5">
                      {[500, 1000, 5000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => handleQuickContribute(g.id, amt)}
                          className="px-2 py-1 rounded-lg bg-[#1D72B8]/10 hover:bg-[#1D72B8]/20 text-[#1D72B8] dark:text-[#93C5FD] text-[10px] font-bold cursor-pointer"
                        >
                          +{formatCurrency(amt)}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-1.5 pt-0.5">
                    <input
                      type="number"
                      placeholder="+ Add saved amount"
                      value={contribInputs[g.id] || ''}
                      onChange={(e) => setContribInputs((p) => ({ ...p, [g.id]: e.target.value }))}
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleContribute(g.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#1D72B8] hover:bg-[#155a96] text-white text-xs font-bold cursor-pointer"
                    >
                      Update
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

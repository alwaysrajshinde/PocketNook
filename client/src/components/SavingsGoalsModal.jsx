import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, ArrowLeft, CheckCircle2, Trash2 } from 'lucide-react';
import {
  loadSavingsGoals,
  createSavingsGoal,
  updateSavingsGoal,
  addGoalContribution,
  deleteSavingsGoal,
  computeGoalProgress,
  SAVINGS_GOALS_EVENT
} from '../services/savingsGoalsService';

const GOAL_PRESETS = [
  { label: 'Emergency Fund', emoji: '🛡️', amount: '50000' },
  { label: 'New Phone', emoji: '📱', amount: '35000' },
  { label: 'Vacation', emoji: '✈️', amount: '25000' },
  { label: 'Bike / Car', emoji: '🚗', amount: '100000' }
];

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
  if (diff < 0) return 'Past target date';
  if (diff === 0) return 'Due today';
  return `${diff}d left`;
}

export default function SavingsGoalsModal({
  isOpen,
  onClose,
  formatCurrency = (v) => `₹${Math.round(v)}`
}) {
  const [goals, setGoals] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState(null);
  const [updatingGoalId, setUpdatingGoalId] = useState(null);
  const [savedInput, setSavedInput] = useState('');

  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setGoals(loadSavingsGoals());
      setShowForm(false);
      setEditingGoalId(null);
      setUpdatingGoalId(null);
      setSavedInput('');
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    const handleSync = (e) => {
      if (Array.isArray(e.detail?.goals)) {
        setGoals(e.detail.goals);
      } else {
        setGoals(loadSavingsGoals());
      }
    };
    window.addEventListener(SAVINGS_GOALS_EVENT, handleSync);
    return () => window.removeEventListener(SAVINGS_GOALS_EVENT, handleSync);
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const openNewForm = () => {
    setEditingGoalId(null);
    setTitle('');
    setTargetAmount('');
    setSavedAmount('');
    setTargetDate('');
    setError('');
    setShowForm(true);
  };

  const openEditForm = (goal) => {
    setEditingGoalId(goal.id);
    setTitle(goal.title || '');
    setTargetAmount(String(goal.targetAmount || ''));
    setSavedAmount(String(goal.savedAmount || '0'));
    setTargetDate(goal.targetDate || '');
    setError('');
    setShowForm(true);
  };

  const handleSaveForm = (e) => {
    e.preventDefault();
    try {
      if (editingGoalId) {
        const cleanTitle = String(title || '').trim();
        const target = parseFloat(targetAmount);
        const saved = Math.max(0, parseFloat(savedAmount) || 0);
        if (!cleanTitle) throw new Error('Goal name is required');
        if (!Number.isFinite(target) || target <= 0) throw new Error('Target amount must be greater than 0');
        setGoals(updateSavingsGoal(editingGoalId, {
          title: cleanTitle,
          targetAmount: target,
          savedAmount: saved,
          targetDate: targetDate || ''
        }));
      } else {
        setGoals(createSavingsGoal({ title, targetAmount, savedAmount, targetDate }));
      }
      setShowForm(false);
      setEditingGoalId(null);
      setError('');
    } catch (err) {
      setError(err?.message || 'Unable to save goal');
    }
  };

  const handleDeleteCurrent = () => {
    if (!editingGoalId) return;
    setGoals(deleteSavingsGoal(editingGoalId));
    setEditingGoalId(null);
    setShowForm(false);
  };

  const handleQuickAdd = (goalId, amount) => {
    setGoals(addGoalContribution(goalId, amount));
  };

  const handleSetSavedTotal = (e, goalId) => {
    e.preventDefault();
    const nextVal = parseFloat(savedInput);
    if (!Number.isFinite(nextVal) || nextVal < 0) return;
    setGoals(updateSavingsGoal(goalId, { savedAmount: nextVal }));
    setUpdatingGoalId(null);
    setSavedInput('');
  };

  const totalSavedAll = goals.reduce((acc, g) => acc + (Number(g.savedAmount) || 0), 0);
  const totalTargetAll = goals.reduce((acc, g) => acc + (Number(g.targetAmount) || 0), 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="savings-goals-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative z-10 w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Clean Header */}
        <div className="px-5 pt-3 pb-3.5 border-b border-slate-100 dark:border-white/10">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {showForm && (
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  aria-label="Back to goals"
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-[#0B1220] dark:text-white cursor-pointer"
                >
                  <ArrowLeft size={16} />
                </button>
              )}
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white tracking-tight">
                {showForm ? (editingGoalId ? 'Edit Goal' : 'New Goal') : 'Savings Goals'}
              </h3>
            </div>

            <div className="flex items-center gap-1.5">
              {!showForm && (
                <button
                  type="button"
                  onClick={openNewForm}
                  className="px-3.5 py-1.5 rounded-full bg-[#0B1220] dark:bg-white text-white dark:text-[#0B1220] text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} />
                  <span>New</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close savings goals"
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {showForm ? (
            <form onSubmit={handleSaveForm} className="space-y-4">
              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-xs font-semibold">
                  {error}
                </div>
              )}

              {!editingGoalId && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Quick templates</div>
                  <div className="flex items-center gap-2 overflow-x-auto scrollbar-none pb-0.5">
                    {GOAL_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setTitle(preset.label);
                          if (!targetAmount) setTargetAmount(preset.amount);
                        }}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                          title === preset.label
                            ? 'bg-[#1D72B8] text-white border-[#1D72B8]'
                            : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {preset.emoji} {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Goal Name</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Emergency Fund"
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 text-sm font-medium text-[#0B1220] dark:text-white focus:outline-none focus:border-[#1D72B8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Target (₹)</label>
                  <input
                    type="number"
                    min="1"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    placeholder="50000"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 text-sm font-medium text-[#0B1220] dark:text-white focus:outline-none focus:border-[#1D72B8]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Saved so far (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={savedAmount}
                    onChange={(e) => setSavedAmount(e.target.value)}
                    placeholder="0"
                    className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 text-sm font-medium text-[#0B1220] dark:text-white focus:outline-none focus:border-[#1D72B8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Target Date (Optional)</label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 text-sm font-medium text-[#0B1220] dark:text-white focus:outline-none focus:border-[#1D72B8]"
                />
              </div>

              <div className="pt-2 flex items-center gap-2.5">
                {editingGoalId && (
                  <button
                    type="button"
                    onClick={handleDeleteCurrent}
                    aria-label="Delete goal"
                    className="px-3.5 py-3 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-[#1D72B8] text-white text-sm font-bold cursor-pointer"
                >
                  {editingGoalId ? 'Update Goal' : 'Create Goal'}
                </button>
              </div>
            </form>
          ) : goals.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="text-3xl">🎯</div>
              <div>
                <p className="text-base font-extrabold text-[#0B1220] dark:text-white">No savings goals yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs mx-auto">
                  Create a dedicated goal for an emergency fund, phone, or trip without affecting your expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewForm}
                className="px-5 py-2.5 rounded-full bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
              >
                Create First Goal
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Calm Open Total */}
              <div className="text-center space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Saved</div>
                <div className="text-3xl font-extrabold text-[#0B1220] dark:text-white tabular-nums tracking-tight">
                  {formatCurrency(totalSavedAll)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  of {formatCurrency(totalTargetAll)} across {goals.length} {goals.length === 1 ? 'goal' : 'goals'}
                </div>
              </div>

              {/* Simple Goal Cards */}
              <div className="space-y-3">
                {goals.map((g) => {
                  const prog = computeGoalProgress(g);
                  const daysLeft = getDaysLeftLabel(g.targetDate);
                  const isUpdating = updatingGoalId === g.id;

                  return (
                    <div
                      key={g.id}
                      className="p-4 rounded-2xl bg-slate-50/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl leading-none" aria-hidden="true">{getGoalEmoji(g.title)}</span>
                          <span className="text-[15px] font-bold text-[#0B1220] dark:text-white truncate">
                            {g.title}
                          </span>
                          {prog.achieved && <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />}
                        </div>
                        <button
                          type="button"
                          onClick={() => openEditForm(g)}
                          className="text-xs font-semibold text-slate-400 hover:text-[#1D72B8] cursor-pointer shrink-0"
                        >
                          Edit
                        </button>
                      </div>

                      <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            prog.achieved ? 'bg-emerald-500' : 'bg-[#1D72B8] dark:bg-[#60A5FA]'
                          }`}
                          style={{ width: `${prog.pct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span>
                          <strong className="text-[#0B1220] dark:text-white">{formatCurrency(g.savedAmount)}</strong> / {formatCurrency(g.targetAmount)} ({prog.pct}%)
                        </span>
                        <span>
                          {prog.achieved ? 'Reached' : daysLeft || `${formatCurrency(prog.remaining)} left`}
                        </span>
                      </div>

                      {/* Simple 1-tap +500 / +1000 or Update Saved Balance */}
                      {isUpdating ? (
                        <form onSubmit={(e) => handleSetSavedTotal(e, g.id)} className="flex items-center gap-2 pt-1">
                          <input
                            type="number"
                            min="0"
                            value={savedInput}
                            onChange={(e) => setSavedInput(e.target.value)}
                            placeholder="New saved total (₹)"
                            className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-white"
                          />
                          <button
                            type="submit"
                            className="px-3.5 py-2 rounded-xl bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setUpdatingGoalId(null)}
                            className="px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <div className="flex items-center gap-2 pt-0.5">
                          {!prog.achieved && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleQuickAdd(g.id, 500)}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] cursor-pointer"
                              >
                                +{formatCurrency(500)}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickAdd(g.id, 1000)}
                                className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] cursor-pointer"
                              >
                                +{formatCurrency(1000)}
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setUpdatingGoalId(g.id);
                              setSavedInput(String(Math.round(Number(g.savedAmount) || 0)));
                            }}
                            className="ml-auto px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-white cursor-pointer"
                          >
                            Update
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

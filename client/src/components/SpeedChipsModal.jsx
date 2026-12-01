import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Zap, X, Plus, Trash2, Edit2, Sparkles, RotateCcw, Check, Loader2 } from 'lucide-react';
import {
  loadSpeedChips,
  saveSpeedChips,
  resetSpeedChips,
  analyzeTransactionsForSpeedChips,
  CHIP_EMOJI_OPTIONS
} from '../services/speedChipsService';
import { useToast } from '../context/ToastContext';

export default function SpeedChipsModal({
  isOpen,
  onClose,
  categories = [],
  formatCurrency
}) {
  const { showToast } = useToast();
  const [chips, setChips] = useState(() => loadSpeedChips());
  const [editingChip, setEditingChip] = useState(null); // null or chip object
  const [analyzing, setAnalyzing] = useState(false);
  const [suggestions, setSuggestions] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setChips(loadSpeedChips());
      setEditingChip(null);
      setSuggestions(null);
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

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      const found = await analyzeTransactionsForSpeedChips();
      if (found.length === 0) {
        showToast('Add a few transactions first to analyze your habits', 'info');
      }
      setSuggestions(found);
    } catch (err) {
      showToast(err.message || 'Could not analyze transactions', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplySuggestions = () => {
    if (!suggestions || suggestions.length === 0) return;
    const cleaned = suggestions.map(({ count: _c, ...rest }) => rest);
    setChips(cleaned);
    saveSpeedChips(cleaned);
    setSuggestions(null);
    showToast('Smart Speed Chips applied!', 'success');
  };

  const handleSaveChip = (e) => {
    e.preventDefault();
    if (!editingChip) return;
    const label = (editingChip.label || '').trim();
    const amount = parseFloat(editingChip.amount);
    if (!label || Number.isNaN(amount) || amount <= 0) {
      showToast('Enter a valid label and amount', 'warning');
      return;
    }

    const exists = chips.some((c) => c.id === editingChip.id);
    const updated = exists
      ? chips.map((c) => (c.id === editingChip.id ? { ...editingChip, label, amount } : c))
      : [...chips, { ...editingChip, label, amount }].slice(0, 6);

    setChips(updated);
    saveSpeedChips(updated);
    setEditingChip(null);
    showToast('Speed chip saved', 'success');
  };

  const handleDeleteChip = (id) => {
    if (chips.length <= 1) {
      showToast('Keep at least 1 speed chip', 'warning');
      return;
    }
    const updated = chips.filter((c) => c.id !== id);
    setChips(updated);
    saveSpeedChips(updated);
  };

  const handleReset = () => {
    const defaults = resetSpeedChips();
    setChips(defaults);
    setSuggestions(null);
    setEditingChip(null);
    showToast('Speed chips reset to defaults', 'info');
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      style={{ touchAction: 'none' }}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Customize Speed Chips"
        className="relative z-10 w-full max-w-md bg-white dark:bg-[#111B2E] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-white/10 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center">
              <Zap size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Speed Chips
              </h3>
              <p className="text-[11px] text-slate-400">
                1-tap shortcuts on your Overview
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Option 1: Smart Analyze from User Transactions */}
        <div className="rounded-2xl p-3.5 bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-white block">
                Smart Chips from History
              </span>
              <span className="text-[11px] text-slate-400 block">
                Auto-pick your most frequent expenses
              </span>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing}
              className="px-3 py-1.5 rounded-full bg-[#1D72B8] hover:bg-[#19629E] text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 flex-shrink-0"
            >
              {analyzing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              <span>{analyzing ? 'Analyzing' : 'Analyze'}</span>
            </button>
          </div>

          {suggestions && suggestions.length > 0 && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-800 dark:text-white"
                  >
                    <span>{s.icon}</span>
                    <span>{s.label}</span>
                    <span className="text-[#1D72B8] dark:text-[#60A5FA] tabular-nums">{formatCurrency(s.amount)}</span>
                    <span className="text-[9px] text-slate-400">×{s.count}</span>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={handleApplySuggestions}
                className="w-full py-2 rounded-xl bg-[#0B1220] dark:bg-white text-white dark:text-[#0B1220] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check size={13} strokeWidth={2.5} />
                <span>Use These Smart Chips</span>
              </button>
            </div>
          )}
        </div>

        {/* Option 2: Add / Edit Custom Chip Form */}
        {editingChip ? (
          <form onSubmit={handleSaveChip} className="rounded-2xl p-4 bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {chips.some((c) => c.id === editingChip.id) ? 'Edit Chip' : 'New Speed Chip'}
              </span>
              <button
                type="button"
                onClick={() => setEditingChip(null)}
                className="text-[11px] font-semibold text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            {/* Emoji Picker */}
            <div className="flex flex-wrap gap-1.5">
              {CHIP_EMOJI_OPTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setEditingChip((prev) => ({ ...prev, icon: emoji }))}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm cursor-pointer transition-all ${
                    editingChip.icon === emoji
                      ? 'bg-[#1D72B8] scale-105 shadow-xs'
                      : 'bg-white dark:bg-[#0B1220] border border-slate-200/70 dark:border-white/10'
                  }`}
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={16}
                placeholder="Label (e.g. Coffee)"
                value={editingChip.label}
                onChange={(e) => setEditingChip((prev) => ({ ...prev, label: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D72B8]/30"
              />
              <input
                type="number"
                min="1"
                step="any"
                placeholder="Amount"
                value={editingChip.amount}
                onChange={(e) => setEditingChip((prev) => ({ ...prev, amount: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1D72B8]/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={editingChip.category}
                onChange={(e) => setEditingChip((prev) => ({ ...prev, category: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {(categories.length > 0
                  ? categories.filter((c) => !c.archived)
                  : [{ name: 'Food & Dining' }, { name: 'Transportation' }, { name: 'Groceries' }, { name: 'Shopping' }, { name: 'Other' }]
                ).map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>

              <select
                value={editingChip.paymentMode}
                onChange={(e) => setEditingChip((prev) => ({ ...prev, paymentMode: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              >
                {['UPI', 'Cash', 'Credit Card', 'Debit Card', 'Net Banking'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#1D72B8] hover:bg-[#19629E] text-white text-xs font-bold cursor-pointer"
            >
              Save Chip
            </button>
          </form>
        ) : (
          /* Current Chips List */
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Active Chips ({chips.length}/6)
              </span>
              {chips.length < 6 && (
                <button
                  type="button"
                  onClick={() => setEditingChip({
                    id: `sc_${Date.now()}`,
                    label: '',
                    icon: '☕',
                    amount: '',
                    category: categories[0]?.name || 'Food & Dining',
                    paymentMode: 'UPI'
                  })}
                  className="text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <Plus size={13} />
                  <span>Add Chip</span>
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-slate-50/70 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-200/60 dark:divide-white/5 overflow-hidden">
              {chips.map((chip) => (
                <div key={chip.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/70 dark:border-white/10 flex items-center justify-center text-sm flex-shrink-0">
                      {chip.icon}
                    </span>
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">
                        {chip.label}
                      </span>
                      <span className="text-[10px] text-slate-400 block truncate">
                        {chip.category} · {chip.paymentMode || 'UPI'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA] tabular-nums mr-1">
                      {formatCurrency(chip.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingChip(chip)}
                      aria-label={`Edit ${chip.label}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-[#1D72B8] hover:bg-blue-50 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteChip(chip.id)}
                      aria-label={`Delete ${chip.label}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="w-full py-2 text-[11px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Reset to Defaults</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

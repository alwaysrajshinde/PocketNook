import React, { useState, useEffect } from 'react';
import { Plus, X, Zap } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const DEFAULT_SPEED_CHIPS = [
  { id: 'sc_chai', label: 'Chai', icon: '☕', amount: 20, category: 'Food & Dining', paymentMode: 'UPI' },
  { id: 'sc_lunch', label: 'Lunch', icon: '🍱', amount: 120, category: 'Food & Dining', paymentMode: 'UPI' },
  { id: 'sc_auto', label: 'Auto', icon: '🛺', amount: 50, category: 'Transportation', paymentMode: 'Cash' },
  { id: 'sc_milk', label: 'Milk', icon: '🥛', amount: 35, category: 'Groceries', paymentMode: 'UPI' },
  { id: 'sc_petrol', label: 'Petrol', icon: '⛽', amount: 200, category: 'Transportation', paymentMode: 'UPI' },
  { id: 'sc_snacks', label: 'Snacks', icon: '🥪', amount: 60, category: 'Food & Dining', paymentMode: 'UPI' }
];

const STORAGE_KEY = 'expense_tracker_speed_chips';

export default function SpeedChips({
  onQuickAdd,
  categories = [],
  formatCurrency = (v) => `₹${Number(v || 0).toLocaleString('en-IN')}`
}) {
  const { showToast } = useToast();
  const [chips, setChips] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_SPEED_CHIPS;
  });

  const [loggingId, setLoggingId] = useState(null);
  const loggingRef = React.useRef(false);
  const [justLoggedId, setJustLoggedId] = useState(null);
  const [isAddingChip, setIsAddingChip] = useState(false);

  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newEmoji, setNewEmoji] = useState('⚡');
  const [newCategory] = useState(categories[0]?.name || 'Food & Dining');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chips));
    } catch (e) {}
  }, [chips]);

  const handleChipClick = async (chip) => {
    if (loggingRef.current || loggingId || !onQuickAdd) return;
    try {
      loggingRef.current = true;
      setLoggingId(chip.id);
      await onQuickAdd({
        amount: chip.amount,
        description: chip.label,
        category: chip.category || 'Food & Dining',
        payment_mode: chip.paymentMode || 'UPI',
        date: new Date().toISOString().slice(0, 10),
        is_refund: false
      });

      setJustLoggedId(chip.id);
      setTimeout(() => setJustLoggedId(null), 1500);

      showToast(`Logged ${chip.icon} ${chip.label} ${formatCurrency(chip.amount)}`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to log quick expense', 'error');
    } finally {
      loggingRef.current = false;
      setLoggingId(null);
    }
  };

  const handleSaveNewChip = (e) => {
    e.preventDefault();
    if (!newLabel.trim()) {
      showToast('Please enter a label for the chip', 'error');
      return;
    }
    const num = parseFloat(newAmount);
    if (isNaN(num) || num <= 0) {
      showToast('Please enter a valid amount', 'error');
      return;
    }

    const newChip = {
      id: `sc_${Date.now()}`,
      label: newLabel.trim(),
      icon: newEmoji || '⚡',
      amount: num,
      category: newCategory,
      paymentMode: 'UPI'
    };

    setChips([...chips, newChip]);
    setNewLabel('');
    setNewAmount('');
    setIsAddingChip(false);
    showToast(`Added speed chip for ${newChip.label}`, 'success');
  };

  const handleDeleteChip = (chipId, e) => {
    e.stopPropagation();
    setChips(chips.filter((c) => c.id !== chipId));
  };

  return (
    <div className="w-full bg-white dark:bg-[#111B2E] rounded-2xl p-3.5 border border-slate-200/80 dark:border-white/10 shadow-xs space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Zap size={13} strokeWidth={2.2} />
          </div>
          <span className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
            Speed Chips
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            · 1-Tap Log
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsAddingChip(!isAddingChip)}
          data-testid="toggle-add-speed-chip"
          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
        >
          <Plus size={12} />
          <span>{isAddingChip ? 'Cancel' : 'New Chip'}</span>
        </button>
      </div>

      {isAddingChip && (
        <form onSubmit={handleSaveNewChip} className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-2 animate-fade-in text-xs">
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">Icon</label>
            <input
              type="text"
              value={newEmoji}
              maxLength={2}
              onChange={(e) => setNewEmoji(e.target.value)}
              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1220] text-center font-semibold"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">Title</label>
            <input
              type="text"
              placeholder="e.g. Metro"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1220]"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 uppercase block mb-1">Amount (₹)</label>
            <input
              type="number"
              placeholder="40"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0B1220] font-semibold"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              data-testid="save-speed-chip-btn"
              className="w-full py-1.5 rounded-lg bg-[#1D72B8] hover:bg-[#165C96] text-white font-semibold text-xs cursor-pointer"
            >
              Add Chip
            </button>
          </div>
        </form>
      )}

      <div
        className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none"
        data-testid="speed-chips-strip"
      >
        {chips.map((chip) => {
          const isLogging = loggingId === chip.id;
          const isSuccess = justLoggedId === chip.id;

          return (
            <div key={chip.id} className="relative group flex-shrink-0 pt-1 pr-1">
              <button
                type="button"
                disabled={Boolean(loggingId)}
                onClick={() => handleChipClick(chip)}
                data-testid={`speed-chip-${chip.id}`}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer select-none active:scale-95 ${
                  isSuccess
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50/90 hover:bg-blue-50/70 dark:bg-white/5 dark:hover:bg-blue-950/30 border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-100 hover:border-blue-300'
                }`}
              >
                <span className="text-sm leading-none">{chip.icon}</span>
                <span>{chip.label}</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  isSuccess
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                }`}>
                  {isLogging ? '...' : isSuccess ? '✓' : formatCurrency(chip.amount)}
                </span>
              </button>

              {chip.id.startsWith('sc_') && !['sc_chai', 'sc_lunch', 'sc_auto'].includes(chip.id) && (
                <button
                  type="button"
                  onClick={(e) => handleDeleteChip(chip.id, e)}
                  title="Remove chip"
                  className="absolute top-0 right-0 w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 hover:bg-rose-500 hover:text-white text-slate-600 dark:text-slate-300 flex items-center justify-center opacity-85 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <X size={10} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

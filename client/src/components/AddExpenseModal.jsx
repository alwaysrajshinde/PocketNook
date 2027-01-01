import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Check, Plus, Calendar, Send, Banknote, CreditCard, Landmark,
  RotateCcw, Receipt, Search, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, CopyCheck, Zap
} from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { useLanguage } from '../context/LanguageContext';
import { getLocalDateStr } from '../utils/localDate';
import { getLocalTransactions, createCategory } from '../services/api';
import { loadSpeedChips, saveSpeedChips } from '../services/speedChipsService';
import { detectDuplicateExpense } from '../services/shareDuplicateService';
import useKeyboardHeight from '../hooks/useKeyboardHeight';

function resolveTxMode(tx) {
  if (!tx) return 'expense';
  if (tx.is_transfer || tx.type === 'transfer') return 'transfer';
  if (tx.type === 'income') return 'income';
  if (tx.is_refund || tx.type === 'refund' || (parseFloat(tx.amount) || 0) < 0) return 'refund';
  return 'expense';
}

export default function AddExpenseModal({
  isOpen,
  onClose,
  onSave,
  categories = [],
  editingTransaction = null,
  currency = '₹',
  initialDate = getLocalDateStr(),
  initialPrefill = null,
  onSaveAnotherSuccess,
  onOpenSmsScanner,
  onCategoryCreated
}) {
  const { t } = useLanguage();
  const keyboardHeight = useKeyboardHeight(isOpen);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartYRef = React.useRef(null);

  const [txMode, setTxMode] = useState(() => resolveTxMode(editingTransaction));
  const isRefund = txMode === 'refund';
  const isIncome = txMode === 'income';
  const isTransfer = txMode === 'transfer';
  const [amount, setAmount] = useState(editingTransaction ? String(Math.abs(editingTransaction.amount)) : '');
  const [category, setCategory] = useState(editingTransaction ? editingTransaction.category : 'Food');
  const [searchCat, setSearchCat] = useState('');
  const [paymentMode, setPaymentMode] = useState(editingTransaction ? (editingTransaction.payment_mode || 'UPI') : 'UPI');
  const [date, setDate] = useState(editingTransaction ? editingTransaction.date : initialDate);
  const [description, setDescription] = useState(editingTransaction ? (editingTransaction.description || '') : '');
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [showCatSearch, setShowCatSearch] = useState(false);
  const [showAdvancedType, setShowAdvancedType] = useState(() => {
    const m = resolveTxMode(editingTransaction || initialPrefill);
    return m === 'refund' || m === 'transfer';
  });
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const submittingRef = React.useRef(false);
  const [miniSuccess, setMiniSuccess] = useState(false);
  const [saveAsSpeedChip, setSaveAsSpeedChip] = useState(false);
  const [chipPinnedNow, setChipPinnedNow] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [pickerMonthGrid, setPickerMonthGrid] = useState(false);
  const [pickerViewMonth, setPickerViewMonth] = useState(() => {
    const base = (editingTransaction?.date || initialDate || getLocalDateStr()).split('-');
    return { y: parseInt(base[0], 10) || new Date().getFullYear(), m: (parseInt(base[1], 10) || (new Date().getMonth() + 1)) - 1 };
  });

  const INCOME_SOURCES = useMemo(() => ([
    { name: 'Salary', icon: 'Landmark', color: '#10B981' },
    { name: 'Freelance', icon: 'Briefcase', color: '#0EA5E9' },
    { name: 'Business', icon: 'TrendingUp', color: '#1D72B8' },
    { name: 'Bonus', icon: 'Gift', color: '#8B5CF6' },
    { name: 'Interest', icon: 'Percent', color: '#14B8A6' },
    { name: 'Other', icon: 'MoreHorizontal', color: '#64748B' }
  ]), []);

  // Reset form state every time modal opens so previous values never linger
  useEffect(() => {
    if (!isOpen) return;
    if (editingTransaction) {
      setTxMode(resolveTxMode(editingTransaction));
      setAmount(String(Math.abs(editingTransaction.amount)));
      setCategory(editingTransaction.category || 'Food');
      setPaymentMode(editingTransaction.payment_mode || 'UPI');
      setDate(editingTransaction.date || initialDate);
      setDescription(editingTransaction.description || '');
    } else if (initialPrefill) {
      setTxMode(resolveTxMode(initialPrefill));
      setAmount(initialPrefill.amount ? String(initialPrefill.amount) : '');
      setCategory(initialPrefill.category || 'Food');
      setPaymentMode(initialPrefill.payment_mode || initialPrefill.paymentMode || 'UPI');
      setDate(initialPrefill.date || initialDate);
      setDescription(initialPrefill.description || initialPrefill.label || '');
    } else {
      setTxMode('expense');
      setAmount('');
      setCategory('Food');
      setPaymentMode('UPI');
      setDate(initialDate);
      setDescription('');
    }
    setSearchCat('');
    setShowAllCategories(false);
    setShowCatSearch(false);
    const resolved = resolveTxMode(editingTransaction || initialPrefill);
    setShowAdvancedType(resolved === 'refund' || resolved === 'transfer');
    setDuplicateConfirmed(false);
    setSaveAsSpeedChip(false);
    setChipPinnedNow(false);
    setShowDatePicker(false);
    setBatchAddedCount(0);
    setAddAnotherFlash(null);
    setDragOffsetY(0);
    dragStartYRef.current = null;
    setError('');
    if (!editingTransaction && !initialPrefill) {
      const firstCat = (categories || []).find((c) => !c.archived)?.name;
      if (firstCat) setCategory(firstCat);
    }
  }, [isOpen, editingTransaction, initialDate, initialPrefill]);

  const [addAnotherFlash, setAddAnotherFlash] = useState(null);
  const [batchAddedCount, setBatchAddedCount] = useState(0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const activeCategories = useMemo(() => {
    return (categories || []).filter((c) => !c.archived);
  }, [categories]);

  const quickCategories = useMemo(() => {
    const fallback = [
      { name: 'Food', icon: 'Utensils', color: '#1D72B8' },
      { name: 'Groceries', icon: 'ShoppingBasket', color: '#10B981' },
      { name: 'Transportation', icon: 'Car', color: '#F59E0B' },
      { name: 'Shopping', icon: 'ShoppingBag', color: '#EC4899' },
      { name: 'Bills', icon: 'Lightbulb', color: '#3B82F6' },
      { name: 'Entertainment', icon: 'Film', color: '#8B5CF6' },
      { name: 'Health', icon: 'HeartPulse', color: '#EF4444' },
      { name: 'Other', icon: 'MoreHorizontal', color: '#64748B' }
    ];
    const source = activeCategories && activeCategories.length > 0 ? activeCategories : fallback;
    const quick = source.filter((c) => Boolean(c.is_quick));
    const base = quick.length >= 4 ? quick : source;
    const slice = base.slice(0, 10);
    if (category) {
      const selectedObj =
        source.find((c) => c.name === category) ||
        slice.find((c) => c.name === category);
      if (selectedObj) {
        const rest = slice.filter((c) => c.name !== category);
        return [selectedObj, ...rest].slice(0, 10);
      }
    }
    return slice;
  }, [activeCategories, category]);

  const filteredCategories = useMemo(() => {
    const matches = activeCategories.filter((c) =>
      (c.name || '').toLowerCase().includes(searchCat.toLowerCase())
    );
    if (!searchCat.trim() && category) {
      const selIdx = matches.findIndex((c) => c.name === category);
      if (selIdx > 0) {
        const sel = matches[selIdx];
        return [sel, ...matches.slice(0, selIdx), ...matches.slice(selIdx + 1)];
      }
    }
    return matches;
  }, [activeCategories, searchCat, category]);

  const existingTransactionsForDupCheck = useMemo(() => {
    if (!isOpen) return [];
    const editId = editingTransaction ? String(editingTransaction.id) : null;
    return getLocalTransactions().filter(
      (tx) => !editId || String(tx.id) !== editId
    );
  }, [isOpen, editingTransaction]);

  const [debouncedDupCheck, setDebouncedDupCheck] = useState({ amount: '', description: '' });

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => {
      setDebouncedDupCheck({ amount, description });
    }, 300);
    return () => clearTimeout(timer);
  }, [isOpen, amount, description]);

  const duplicateWarning = useMemo(() => {
    if (!isOpen || isRefund || isIncome || isTransfer) return { isDuplicate: false };
    const parsedAmt = parseFloat(debouncedDupCheck.amount);
    const trimmedDesc = (debouncedDupCheck.description || '').trim();
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0 || !date || !trimmedDesc) {
      return { isDuplicate: false };
    }
    return detectDuplicateExpense(
      { amount: parsedAmt, date, merchant: trimmedDesc, paymentMode },
      existingTransactionsForDupCheck
    );
  }, [isOpen, isRefund, debouncedDupCheck, date, paymentMode, existingTransactionsForDupCheck]);

  useEffect(() => {
    setDuplicateConfirmed(false);
  }, [amount, date, description, paymentMode]);

  if (!isOpen) return null;

  const todayStr = getLocalDateStr();
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayStr = getLocalDateStr(yesterdayDate);

  const handleQuickAddAmount = (addVal) => {
    const current = parseFloat(amount) || 0;
    setAmount(String(current + addVal));
  };

  const handleQuickCreateCategory = async (rawName) => {
    const trimmed = String(rawName || '').trim();
    if (!trimmed || creatingCategory) return;
    try {
      setCreatingCategory(true);
      const created = await createCategory({
        name: trimmed,
        icon: 'Tag',
        color: '#1D72B8',
        is_quick: true
      });
      const finalName = created?.name || trimmed;
      setCategory(finalName);
      setSearchCat('');
      setShowCatSearch(false);
      if (onCategoryCreated) onCategoryCreated(created || { id: Date.now(), name: finalName, icon: 'Tag', color: '#1D72B8', is_quick: true });
    } catch (err) {
      setError(err?.message || 'Could not create category');
    } finally {
      setCreatingCategory(false);
    }
  };

  const hasExactCategoryMatch = !searchCat.trim() || categories.some(
    (c) => String(c.name || '').toLowerCase() === searchCat.trim().toLowerCase()
  );

  const handleSetQuickDate = (offsetDays) => {
    const target = new Date();
    target.setDate(target.getDate() - offsetDays);
    setDate(getLocalDateStr(target));
  };

  const handleSubmit = async (e, keepOpen = false) => {
    if (e && e.preventDefault) e.preventDefault();
    if (submittingRef.current || saving) return;
    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
      setError('Please enter a valid positive amount');
      return;
    }
    if (!category) {
      setError('Please select a category');
      return;
    }
    if (!date) {
      setError('Please choose a date');
      return;
    }
    if (duplicateWarning.isDuplicate && !duplicateConfirmed) {
      setDuplicateConfirmed(true);
      return;
    }

    try {
      submittingRef.current = true;
      setSaving(true);
      setError('');
      const savedAmt = parseFloat(amount);
      const savedCat = category;
      await onSave({
        id: editingTransaction?.id,
        amount: savedAmt,
        category: savedCat,
        payment_mode: paymentMode,
        date,
        description,
        type: isIncome ? 'income' : isTransfer ? 'transfer' : 'expense',
        is_refund: isRefund,
        is_transfer: isTransfer,
        skipCelebration: keepOpen
      });

      if (!editingTransaction && txMode === 'expense' && saveAsSpeedChip && !chipPinnedNow) {
        const currentChips = loadSpeedChips();
        const chipLabel = (description || savedCat || 'Quick').trim().slice(0, 18);
        const exists = currentChips.some(
          (c) => String(c.label || '').toLowerCase() === chipLabel.toLowerCase() && Number(c.amount) === savedAmt
        );
        if (!exists) {
          saveSpeedChips([
            ...currentChips,
            {
              id: `sc_${Date.now()}`,
              label: chipLabel,
              icon: '⚡',
              amount: savedAmt,
              category: savedCat,
              paymentMode
            }
          ]);
        }
        setSaveAsSpeedChip(false);
      }

      if (keepOpen) {
        const nextCount = batchAddedCount + 1;
        setBatchAddedCount(nextCount);
        setAddAnotherFlash({ id: Date.now(), amount: savedAmt, category: savedCat, count: nextCount });
        setTimeout(() => setAddAnotherFlash(null), 1650);
        setAmount('');
        setDescription('');
        setMiniSuccess(true);
        setTimeout(() => setMiniSuccess(false), 1650);
        if (onSaveAnotherSuccess) onSaveAnotherSuccess();
      } else {
        setBatchAddedCount(0);
        setAddAnotherFlash(null);
        setAmount('');
        setDescription('');
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save transaction');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const parsedAmt = parseFloat(amount);
  const hasValidAmt = !isNaN(parsedAmt) && parsedAmt > 0;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 animate-fade-in"
      style={{ paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined }}
    >
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Mobile Bottom Sheet / Desktop Card (adjustNothing + keyboardHeight avoids Android IME resize lag) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
        className={`relative z-10 w-full max-w-md soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl sm:shadow-xl max-h-[92%] sm:max-h-[88%] flex flex-col overflow-hidden border touch-manipulation ${
          addAnotherFlash
            ? 'border-emerald-400/75 ring-2 ring-emerald-400/35 animate-add-another-pulse'
            : 'border-white/60 dark:border-white/10 animate-slide-up'
        }`}
        style={{
          overscrollBehavior: 'contain',
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : undefined,
          transition: dragOffsetY > 0 ? 'none' : undefined
        }}
      >
        {/* Top emerald shimmer progress sweep on Add Another */}
        {addAnotherFlash && (
          <div className="pointer-events-none absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-emerald-400 via-sky-400 to-emerald-400 animate-batch-bar z-30" />
        )}

        {/* Distinct "Add Another" Quick-Tuck Banner */}
        {addAnotherFlash && (
          <div
            key={addAnotherFlash.id}
            data-testid="add-another-flash"
            className="mx-4 mt-2.5 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-[#0B1220] via-[#111B2E] to-[#0E3F6B] text-white border border-emerald-400/45 shadow-lg flex items-center justify-between gap-2 animate-add-another-pill"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-300 via-amber-400 to-amber-500 text-[#0B1220] font-black text-xs flex items-center justify-center shrink-0 shadow-sm shadow-amber-400/40 animate-spin-once">
                ₹
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-extrabold text-emerald-300 truncate">
                  Tucked {currency}{addAnotherFlash.amount.toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  {addAnotherFlash.category} · Ready for next
                </div>
              </div>
            </div>
            <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 shrink-0">
              #{addAnotherFlash.count} Saved
            </span>
          </div>
        )}

        {/* Swipe-to-dismiss drag handle + Atmospheric Top Bar */}
        <div
          className="sm:hidden flex justify-center pt-2 pb-0.5 flex-shrink-0 cursor-grab"
          onTouchStart={(e) => { dragStartYRef.current = e.touches[0].clientY; }}
          onTouchMove={(e) => {
            if (dragStartYRef.current === null) return;
            const dy = e.touches[0].clientY - dragStartYRef.current;
            if (dy > 0) setDragOffsetY(dy);
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 85) {
              setDragOffsetY(0);
              onClose();
            } else {
              setDragOffsetY(0);
            }
            dragStartYRef.current = null;
          }}
        >
          <span className="w-10 h-1 rounded-full bg-slate-400/50 dark:bg-white/25" />
        </div>
        <div className="flex items-center justify-between gap-2 px-3.5 sm:px-4 pt-1.5 sm:pt-3 pb-1 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-full bg-white/95 hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 border border-white/70 dark:border-white/10 flex items-center justify-center text-[#0B1220] dark:text-white shadow-xs transition-colors cursor-pointer shrink-0"
          >
            <X size={16} strokeWidth={2} />
          </button>

          {/* Clean 2-Way Primary Switcher (Expense | Income) */}
          <div className="flex-1 max-w-[220px] mx-auto grid grid-cols-2 bg-slate-200/70 dark:bg-white/10 p-1 rounded-full">
            {[
              { id: 'expense', label: t('expense', 'Expense'), activeClass: 'bg-[#1D72B8] text-white shadow-xs' },
              { id: 'income', label: t('income', 'Income'), activeClass: 'bg-emerald-600 text-white shadow-xs' }
            ].map((mode) => {
              const isActive = txMode === mode.id || (mode.id === 'expense' && (isRefund || isTransfer));
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-testid={`tx-mode-${mode.id}`}
                  onClick={() => {
                    setTxMode(mode.id);
                    if (mode.id === 'income') {
                      setShowAdvancedType(false);
                      setSaveAsSpeedChip(false);
                      if (!editingTransaction) {
                        setCategory('Salary');
                        if (paymentMode === 'Credit Card' || paymentMode === 'Debit Card') {
                          setPaymentMode('Net Banking');
                        }
                      }
                    } else if (!editingTransaction && INCOME_SOURCES.some((s) => s.name === category)) {
                      setCategory((categories || []).find((c) => !c.archived)?.name || 'Food & Dining');
                    }
                  }}
                  className={`px-3 py-1.5 min-h-[34px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap text-center touch-manipulation ${
                    isActive && !isRefund && !isTransfer
                      ? mode.activeClass
                      : isActive && mode.id === 'expense'
                        ? 'bg-slate-700 dark:bg-slate-200 text-white dark:text-[#0B1220] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-1.5 shrink-0">
            {miniSuccess && (
              <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center animate-fade-in" title="Saved">
                <Check size={14} strokeWidth={3} />
              </span>
            )}
            {!editingTransaction && !isIncome && !isRefund && !isTransfer && (
              <button
                type="button"
                data-testid="add-expense-save-speed-chip"
                onClick={() => {
                  if (chipPinnedNow || saveAsSpeedChip) {
                    setSaveAsSpeedChip(false);
                    setChipPinnedNow(false);
                    return;
                  }
                  if (hasValidAmt) {
                    const currentChips = loadSpeedChips();
                    const chipLabel = (description || category || 'Quick').trim().slice(0, 18);
                    const exists = currentChips.some(
                      (c) => String(c.label || '').toLowerCase() === chipLabel.toLowerCase() && Number(c.amount) === parsedAmt
                    );
                    if (!exists) {
                      saveSpeedChips([
                        ...currentChips,
                        {
                          id: `sc_${Date.now()}`,
                          label: chipLabel,
                          icon: '⚡',
                          amount: parsedAmt,
                          category,
                          paymentMode
                        }
                      ]);
                    }
                    setChipPinnedNow(true);
                    setSaveAsSpeedChip(true);
                  } else {
                    setSaveAsSpeedChip(true);
                  }
                }}
                title="Pin as 1-Tap Home Speed Chip"
                className={`h-8 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                  chipPinnedNow || saveAsSpeedChip
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/90 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[#1D72B8] dark:text-[#60A5FA]'
                }`}
              >
                {chipPinnedNow || saveAsSpeedChip ? (
                  <>
                    <Check size={12} strokeWidth={2.6} />
                    <span>{chipPinnedNow ? 'Chip Saved' : 'Speed Chip'}</span>
                  </>
                ) : (
                  <>
                    <Zap size={12} />
                    <span>Speed Chip</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Natural User Flow: 1. Amount -> 2. What for (Category + Note) -> 3. How & When (Payment + Date) */}
        <form
          id="add-expense-form"
          noValidate
          onSubmit={(e) => handleSubmit(e, false)}
          className="flex-1 overflow-y-auto px-4 pb-3 space-y-3"
        >
          {duplicateWarning.isDuplicate && (
            <div
              data-testid="add-expense-duplicate-warning"
              className="px-3.5 py-2.5 bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-700/50 rounded-2xl text-amber-900 dark:text-amber-200 text-[11px] flex items-start gap-2"
            >
              <CopyCheck size={14} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <div className="font-bold">Possible Duplicate Expense</div>
                <p>{duplicateWarning.matchReason} Tap Save again to confirm if intentional.</p>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-600 dark:text-rose-300 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* STEP 1: HOW MUCH? */}
          <div className="pt-1 pb-1 text-center space-y-2">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 block">
              {editingTransaction
                ? 'Edit amount'
                : isIncome
                  ? 'How much did you earn?'
                  : isRefund
                    ? 'How much was refunded?'
                    : isTransfer
                      ? 'How much did you transfer?'
                      : 'How much did you spend?'}
            </span>

            <div className="relative flex items-baseline justify-center gap-1">
              <span className={`text-2xl font-bold ${isRefund || isIncome ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                {currency}
              </span>
              <input
                type="number"
                inputMode="decimal"
                enterKeyHint="next"
                step="any"
                min="0.01"
                required
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`w-44 bg-transparent text-center text-4xl font-extrabold focus:outline-none tabular-nums placeholder:text-slate-400/50 dark:placeholder:text-slate-600 ${
                  isRefund
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[#0B1220] dark:text-white'
                }`}
              />
              {hasValidAmt && (
                <button
                  type="button"
                  onClick={() => setAmount('')}
                  aria-label="Clear amount"
                  className="absolute right-4 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/80 dark:bg-white/10 text-[#1D72B8] dark:text-[#60A5FA] hover:bg-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 w-full">
              {(isIncome ? [1000, 5000, 10000, 25000] : [50, 100, 500, 1000]).map((quickVal) => (
                <button
                  key={quickVal}
                  type="button"
                  onClick={() => handleQuickAddAmount(quickVal)}
                  className="px-1.5 sm:px-3 min-h-[36px] rounded-full text-[11px] sm:text-xs font-semibold bg-white/90 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] text-[#0B1220] dark:text-slate-200 shadow-xs transition-colors cursor-pointer active:scale-95 tabular-nums text-center whitespace-nowrap"
                >
                  +{currency}{quickVal >= 1000 && isIncome ? `${quickVal / 1000}k` : quickVal.toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          {/* STEP 2: WHAT FOR? (Category + Note) */}
          <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            <div className="px-3.5 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {isIncome ? 'Income source' : t('category', 'What was it for?')}
                  </span>
                  {!isIncome && (
                  <button
                    type="button"
                    data-testid="add-expense-category-search-toggle"
                    onClick={() => {
                      setShowCatSearch((prev) => {
                        if (prev) setSearchCat('');
                        return !prev;
                      });
                    }}
                    aria-label="Search categories"
                    title="Search categories"
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      showCatSearch
                        ? 'bg-[#1D72B8] text-white'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#1D72B8]'
                    }`}
                  >
                    <Search size={11} strokeWidth={2.3} />
                  </button>
                  )}
                </div>

                {!isIncome && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer flex-shrink-0"
                >
                  <span>{showAllCategories ? 'Less' : t('moreCategories', 'All')}</span>
                  {showAllCategories ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>
                )}
              </div>

              {showCatSearch && (
                <div className="relative animate-fade-in">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    autoComplete="on"
                    autoCorrect="on"
                    spellCheck={true}
                    enterKeyHint="search"
                    data-testid="add-expense-category-search"
                    placeholder={t('searchCategories', 'Type to filter categories...')}
                    value={searchCat}
                    onChange={(e) => setSearchCat(e.target.value)}
                    className="w-full h-8 pl-7 pr-7 bg-slate-50/90 dark:bg-[#0B1220] border border-slate-200/80 dark:border-white/10 rounded-lg text-[16px] sm:text-[11px] font-medium text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#1D72B8]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchCat('');
                      setShowCatSearch(false);
                    }}
                    aria-label="Close category search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {/* Category Picker: either complete grid (when More/All is open) or single horizontal slider */}
              {showAllCategories && !searchCat.trim() ? (
                <div className="pt-1 animate-fade-in">
                  <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {filteredCategories.map((c) => {
                      const isSelected = category === c.name;
                      const catColor = c.color || '#1D72B8';
                      return (
                        <button
                          key={c.id || c.name}
                          type="button"
                          onClick={() => {
                            setCategory(c.name);
                            setShowAllCategories(false);
                          }}
                          className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold truncate text-left border cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-[#1D72B8] bg-[#1D72B8] text-white shadow-xs'
                              : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8]/50 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : `${catColor}15` }}
                          >
                            <CategoryIcon name={c.name} icon={c.icon} color={isSelected ? '#FFFFFF' : catColor} size={12} />
                          </span>
                          <span className="truncate">{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 overflow-x-auto overscroll-x-contain scrollbar-none pb-0.5">
                  {(isIncome ? INCOME_SOURCES : (searchCat.trim() ? filteredCategories : quickCategories)).length > 0 ? (
                    (isIncome ? INCOME_SOURCES : (searchCat.trim() ? filteredCategories : quickCategories)).map((cat) => {
                      const isSelected = category === cat.name;
                      const catColor = cat.color || '#1D72B8';
                      return (
                        <button
                          key={cat.id || cat.name}
                          type="button"
                          onClick={() => {
                            setCategory(cat.name);
                            if (searchCat) {
                              setSearchCat('');
                              setShowCatSearch(false);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-all cursor-pointer active:scale-95 ${
                            isSelected
                              ? (isIncome ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/25' : 'bg-[#1D72B8] border-[#1D72B8] text-white shadow-xs ring-2 ring-[#1D72B8]/25')
                              : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-[#0B1220] dark:text-slate-200 hover:border-[#1D72B8]/50'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0"
                            style={{
                              backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : `${catColor}15`
                            }}
                          >
                            <CategoryIcon
                              name={cat.name}
                              icon={cat.icon}
                              color={isSelected ? '#FFFFFF' : catColor}
                              size={13}
                            />
                          </span>
                          <span>{cat.name}</span>
                        </button>
                      );
                    })
                  ) : (
                    !searchCat.trim() && (
                      <span className="text-xs text-slate-400 py-1 px-1">
                        No matching categories
                      </span>
                    )
                  )}
                  {searchCat.trim() && !hasExactCategoryMatch && (
                    <button
                      type="button"
                      disabled={creatingCategory}
                      data-testid="add-expense-quick-create-category"
                      onClick={() => handleQuickCreateCategory(searchCat)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold whitespace-nowrap flex-shrink-0 shadow-xs cursor-pointer disabled:opacity-60"
                    >
                      <Plus size={13} strokeWidth={2.5} />
                      <span>{creatingCategory ? 'Creating...' : `Create "${searchCat.trim()}"`}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="px-3.5 py-2.5 flex items-center gap-2.5">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex-shrink-0">
                Note
              </span>
              <input
                type="text"
                name="expense_note"
                autoComplete="on"
                autoCorrect="on"
                autoCapitalize="sentences"
                spellCheck={true}
                enterKeyHint="done"
                placeholder={isIncome ? 'Source or payer note (optional)...' : t('notesPlaceholder', 'Add a short note (optional)...')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-xs font-medium text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none scroll-mb-4"
              />
            </div>
          </div>

          {/* STEP 3: HOW & WHEN? (Pre-filled defaults: UPI + Today) */}
          <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex-shrink-0">
                {isIncome ? 'Received in' : 'Paid via'}
              </span>
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {(isIncome
                  ? [
                      { id: 'Net Banking', label: 'Bank', icon: Landmark },
                      { id: 'UPI', label: 'UPI', icon: Send },
                      { id: 'Cash', label: 'Cash', icon: Banknote }
                    ]
                  : [
                      { id: 'UPI', label: 'UPI', icon: Send },
                      { id: 'Cash', label: 'Cash', icon: Banknote },
                      { id: 'Credit Card', label: 'Card', icon: CreditCard },
                      { id: 'Net Banking', label: 'Bank', icon: Landmark }
                    ]
                ).map((mode) => {
                  const Icon = mode.icon;
                  const isSelected = paymentMode === mode.id || (mode.id === 'Credit Card' && paymentMode === 'Debit Card');
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setPaymentMode(mode.id)}
                      className={`inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-full border text-[11px] font-semibold transition-all cursor-pointer active:scale-95 flex-shrink-0 ${
                        isSelected
                          ? (isIncome ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs' : 'bg-[#1D72B8] border-[#1D72B8] text-white shadow-xs')
                          : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D72B8]/50'
                      }`}
                    >
                      <Icon size={11} className={isSelected ? 'text-white' : 'text-slate-400'} />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Calendar size={13} className="text-[#1D72B8] dark:text-[#60A5FA]" />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('date', 'When')}</span>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetQuickDate(0)}
                  className={`px-2.5 min-h-[32px] py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    date === todayStr
                      ? 'bg-[#1D72B8] text-white'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('today', 'Today')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSetQuickDate(1)}
                  className={`px-2.5 min-h-[32px] py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    date === yesterdayStr
                      ? 'bg-[#1D72B8] text-white'
                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t('yesterday', 'Yesterday')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const parts = (date || todayStr).split('-');
                    setPickerViewMonth({
                      y: parseInt(parts[0], 10) || new Date().getFullYear(),
                      m: (parseInt(parts[1], 10) || (new Date().getMonth() + 1)) - 1
                    });
                    setPickerMonthGrid(false);
                    setShowDatePicker(true);
                  }}
                  data-testid="add-expense-custom-date-btn"
                  className={`h-8 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    date !== todayStr && date !== yesterdayStr
                      ? 'bg-[#1D72B8] text-white'
                      : 'bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[#0B1220] dark:text-slate-200'
                  }`}
                >
                  <Calendar size={11} />
                  <span>
                    {(() => {
                      const [y, m, d] = (date || todayStr).split('-').map((v) => parseInt(v, 10));
                      if (!y || !m || !d) return 'Pick Date';
                      return new Date(y, m - 1, d).toLocaleDateString('default', { month: 'short', day: 'numeric' });
                    })()}
                  </span>
                </button>
              </div>
            </div>

            {/* Optional Refund / Transfer toggle (Expense mode only) */}
            {!isIncome && (
            <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAdvancedType((v) => !v)}
                className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-[#1D72B8] dark:hover:text-[#60A5FA] flex items-center gap-1 cursor-pointer touch-manipulation"
              >
                <RotateCcw size={11} />
                <span>{isRefund ? 'Marked as Refund' : isTransfer ? 'Marked as Transfer' : 'Refund or Transfer?'}</span>
              </button>
              {(showAdvancedType || isRefund || isTransfer) && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="tx-mode-refund"
                    onClick={() => setTxMode(isRefund ? 'expense' : 'refund')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer touch-manipulation ${
                      isRefund
                        ? 'bg-teal-600 border-teal-600 text-white'
                        : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t('refund', 'Refund')}
                  </button>
                  <button
                    type="button"
                    data-testid="tx-mode-transfer"
                    onClick={() => setTxMode(isTransfer ? 'expense' : 'transfer')}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer touch-manipulation ${
                      isTransfer
                        ? 'bg-slate-700 dark:bg-slate-200 border-slate-700 dark:border-slate-200 text-white dark:text-[#0B1220]'
                        : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t('transfer', 'Transfer')}
                  </button>
                </div>
              )}
            </div>
            )}
          </div>
        </form>

        {/* One-Handed Thumb-Friendly Action Footer */}
        <div className="px-3.5 sm:px-4 py-3 pb-safe bg-white/95 dark:bg-[#0B1220]/95 border-t border-slate-200/70 dark:border-white/10 flex items-center gap-2 flex-shrink-0">
          {!editingTransaction && (
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSubmit(e, true)}
              className="h-11 px-4 bg-slate-200/75 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-[#0B1220] dark:text-white rounded-full font-semibold text-[13px] transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] whitespace-nowrap"
            >
              <Plus size={15} strokeWidth={2.3} />
              <span>{t('addAnother', 'Add Another')}</span>
            </button>
          )}

          <button
            type="submit"
            form="add-expense-form"
            disabled={saving}
            className={`h-11 px-5 rounded-full font-semibold text-[13px] text-white transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] whitespace-nowrap ${
              isRefund || isIncome
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-[#1D72B8] hover:bg-[#165C96]'
            } flex-1`}
          >
            <Check size={15} strokeWidth={2.5} />
            <span>
              {saving
                ? 'Saving...'
                : editingTransaction
                  ? (isRefund || isIncome ? t('saveIncome', 'Update Income') : t('saveExpense', 'Update Expense'))
                  : hasValidAmt
                    ? `Save ${currency}${parsedAmt.toLocaleString('en-IN')}`
                    : (isRefund || isIncome ? t('saveIncome', 'Save Income') : t('saveExpense', 'Save Expense'))}
            </span>
          </button>
        </div>
      </div>

      {/* Clean 1-Tap Custom Calendar Date Picker */}
      {showDatePicker && (() => {
        const { y, m } = pickerViewMonth;
        const firstDay = new Date(y, m, 1).getDay();
        const totalDays = new Date(y, m + 1, 0).getDate();
        const monthLabel = new Date(y, m, 1).toLocaleString('default', { month: 'long', year: 'numeric' });
        const monthPrefix = `${y}-${String(m + 1).padStart(2, '0')}`;
        const cells = [];
        for (let i = 0; i < firstDay; i += 1) cells.push(null);
        for (let d = 1; d <= totalDays; d += 1) cells.push(d);

        const txDateSet = new Set(
          existingTransactionsForDupCheck
            .filter((t) => t && !t.is_deleted)
            .map((t) => String(t.date || '').slice(0, 10))
        );

        const activeKey = (date || todayStr).slice(0, 10);
        const selParts = activeKey.split('-').map((v) => parseInt(v, 10));
        const selObj = selParts.length === 3 ? new Date(selParts[0], selParts[1] - 1, selParts[2]) : new Date();
        const selReadable = selObj.toLocaleDateString('default', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

        const stepPickerMonth = (delta) => {
          const next = new Date(y, m + delta, 1);
          setPickerViewMonth({ y: next.getFullYear(), m: next.getMonth() });
        };

        const nowObj = new Date();
        const isViewingCurrentMonth = y === nowObj.getFullYear() && m === nowObj.getMonth();
        const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

        const closePicker = () => {
          setPickerMonthGrid(false);
          setShowDatePicker(false);
        };

        const pickDate = (targetStr) => {
          setDate(targetStr);
          closePicker();
        };

        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in">
            <div className="fixed inset-0" onClick={closePicker} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Select Date"
              className="relative z-10 w-full max-w-[330px] bg-white dark:bg-[#111B2E] rounded-3xl p-5 shadow-2xl border border-slate-200/80 dark:border-white/10 space-y-3.5 animate-scale-in"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-white/10">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Date</span>
                  <span className="text-sm font-extrabold text-[#0B1220] dark:text-white truncate block">{selReadable}</span>
                </div>
                {(!isViewingCurrentMonth || activeKey !== todayStr) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPickerViewMonth({ y: nowObj.getFullYear(), m: nowObj.getMonth() });
                      pickDate(todayStr);
                    }}
                    className="px-3 py-1 rounded-full bg-[#1D72B8]/12 hover:bg-[#1D72B8]/20 text-[#1D72B8] dark:text-[#60A5FA] text-[11px] font-bold cursor-pointer active:scale-95 transition-all shrink-0"
                  >
                    Today
                  </button>
                )}
              </div>

              {/* Month / Year Navigation */}
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => pickerMonthGrid ? setPickerViewMonth({ y: y - 1, m }) : stepPickerMonth(-1)}
                  aria-label={pickerMonthGrid ? 'Previous year' : 'Previous month'}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-200 cursor-pointer active:scale-95 transition-transform"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setPickerMonthGrid((v) => !v)}
                  className="px-3 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-extrabold text-[#0B1220] dark:text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>{pickerMonthGrid ? y : monthLabel}</span>
                  <ChevronDown size={13} className={`transition-transform duration-200 ${pickerMonthGrid ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => pickerMonthGrid ? setPickerViewMonth({ y: y + 1, m }) : stepPickerMonth(1)}
                  aria-label={pickerMonthGrid ? 'Next year' : 'Next month'}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-200 cursor-pointer active:scale-95 transition-transform"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {pickerMonthGrid ? (
                <div className="grid grid-cols-3 gap-1.5 py-1">
                  {MONTH_NAMES.map((mn, idx) => {
                    const isCur = idx === m;
                    return (
                      <button
                        key={mn}
                        type="button"
                        onClick={() => {
                          setPickerViewMonth({ y, m: idx });
                          setPickerMonthGrid(false);
                        }}
                        className={`py-2.5 rounded-2xl text-xs font-bold cursor-pointer active:scale-95 transition-all ${
                          isCur
                            ? 'bg-[#1D72B8] text-white shadow-xs'
                            : 'bg-slate-100/80 dark:bg-white/[0.05] text-[#0B1220] dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10'
                        }`}
                      >
                        {mn}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-400">
                    {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
                      <span key={w}>{w}</span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1 text-center">
                    {cells.map((day, idx) => {
                      if (!day) return <span key={`e-${idx}`} />;
                      const cellStr = `${monthPrefix}-${String(day).padStart(2, '0')}`;
                      const isSel = cellStr === activeKey;
                      const isToday = cellStr === todayStr;
                      const isFuture = cellStr > todayStr;
                      const hasTx = txDateSet.has(cellStr);
                      return (
                        <button
                          key={cellStr}
                          type="button"
                          onClick={() => pickDate(cellStr)}
                          className={`relative w-9 h-9 mx-auto rounded-full text-xs font-bold tabular-nums flex flex-col items-center justify-center transition-all cursor-pointer active:scale-90 ${
                            isSel
                              ? 'bg-[#1D72B8] text-white shadow-xs'
                              : isToday
                                ? 'ring-1.5 ring-[#1D72B8] text-[#1D72B8] dark:text-[#60A5FA]'
                                : isFuture
                                  ? 'text-slate-300 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-white/5'
                                  : 'text-[#0B1220] dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                          }`}
                        >
                          <span className="leading-none">{day}</span>
                          {hasTx && (
                            <span className={`w-1 h-1 rounded-full mt-0.5 ${isSel ? 'bg-white' : 'bg-[#1D72B8] dark:bg-[#60A5FA]'}`} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={closePicker}
                className="w-full h-10 rounded-full bg-slate-200/75 dark:bg-white/10 text-[13px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer active:scale-[0.98] transition-transform"
              >
                Close
              </button>
            </div>
          </div>
        );
      })()}
    </div>,
    document.body
  );
}

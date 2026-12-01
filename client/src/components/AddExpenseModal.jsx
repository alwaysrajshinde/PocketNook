import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, Check, Plus, Calendar, DollarSign, Send, Banknote, CreditCard, Landmark, 
  RotateCcw, Receipt, Search, ChevronDown, ChevronUp, Sparkles
} from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import { useLanguage } from '../context/LanguageContext';

export default function AddExpenseModal({
  isOpen,
  onClose,
  onSave,
  categories = [],
  editingTransaction = null,
  currency = "₹",
  initialDate = new Date().toISOString().slice(0, 10),
  onSaveAnotherSuccess
}) {
  const { t } = useLanguage();

  const [isRefund, setIsRefund] = useState(editingTransaction ? Boolean(editingTransaction.is_refund) : false);
  const [amount, setAmount] = useState(editingTransaction ? String(Math.abs(editingTransaction.amount)) : '');
  const [category, setCategory] = useState(editingTransaction ? editingTransaction.category : 'Food');
  const [searchCat, setSearchCat] = useState('');
  const [paymentMode, setPaymentMode] = useState(editingTransaction ? (editingTransaction.payment_mode || 'UPI') : 'UPI');
  const [date, setDate] = useState(editingTransaction ? editingTransaction.date : initialDate);
  const [description, setDescription] = useState(editingTransaction ? (editingTransaction.description || '') : '');
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [miniSuccess, setMiniSuccess] = useState(false);

  // Reset form state every time modal opens so previous values never linger
  useEffect(() => {
    if (!isOpen) return;
    if (editingTransaction) {
      setIsRefund(Boolean(editingTransaction.is_refund));
      setAmount(String(Math.abs(editingTransaction.amount)));
      setCategory(editingTransaction.category || 'Food');
      setPaymentMode(editingTransaction.payment_mode || 'UPI');
      setDate(editingTransaction.date || initialDate);
      setDescription(editingTransaction.description || '');
    } else {
      setIsRefund(false);
      setAmount('');
      setCategory('Food');
      setPaymentMode('UPI');
      setDate(initialDate);
      setDescription('');
    }
    setSearchCat('');
    setShowAllCategories(false);
    setError('');
  }, [isOpen, editingTransaction, initialDate]);

  // Filter out archived categories
  const activeCategories = useMemo(() => {
    return (categories || []).filter(c => !c.archived);
  }, [categories]);

  // Curated quick categories
  const quickCategories = useMemo(() => {
    if (!activeCategories || activeCategories.length === 0) {
      return [
        { name: 'Food', icon: 'Utensils', color: '#6C47FF' },
        { name: 'Groceries', icon: 'ShoppingBasket', color: '#10B981' },
        { name: 'Transportation', icon: 'Car', color: '#F59E0B' },
        { name: 'Shopping', icon: 'ShoppingBag', color: '#EC4899' },
        { name: 'Bills', icon: 'Lightbulb', color: '#3B82F6' },
        { name: 'Entertainment', icon: 'Film', color: '#8B5CF6' },
        { name: 'Health', icon: 'HeartPulse', color: '#EF4444' },
        { name: 'Other', icon: 'MoreHorizontal', color: '#64748B' }
      ];
    }
    const quick = activeCategories.filter((c) => Boolean(c.is_quick));
    if (quick.length >= 4) return quick.slice(0, 8);
    return activeCategories.slice(0, 8);
  }, [activeCategories]);

  // Filtered categories for full search
  const filteredCategories = useMemo(() => {
    return activeCategories.filter((c) =>
      (c.name || '').toLowerCase().includes(searchCat.toLowerCase())
    );
  }, [activeCategories, searchCat]);

  if (!isOpen) return null;

  const handleQuickAddAmount = (addVal) => {
    const current = parseFloat(amount) || 0;
    setAmount(String(current + addVal));
  };

  const handleSetQuickDate = (offsetDays) => {
    const target = new Date();
    target.setDate(target.getDate() - offsetDays);
    setDate(target.toISOString().slice(0, 10));
  };

  const handleSubmit = async (e, keepOpen = false) => {
    if (e && e.preventDefault) e.preventDefault();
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

    try {
      setSaving(true);
      setError('');
      await onSave({
        id: editingTransaction?.id,
        amount: parseFloat(amount),
        category,
        payment_mode: paymentMode,
        date,
        description,
        is_refund: isRefund
      });

      if (keepOpen) {
        setAmount('');
        setDescription('');
        setMiniSuccess(true);
        setTimeout(() => setMiniSuccess(false), 2000);
        if (onSaveAnotherSuccess) onSaveAnotherSuccess();
      } else {
        setAmount('');
        setDescription('');
        onClose();
      }
    } catch (err) {
      setError(err.message || 'Failed to save transaction');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/65 backdrop-blur-sm animate-fade-in">
      {/* Backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      {/* Modal Card / Bottom Sheet */}
      <div className="relative w-full max-w-lg bg-[#F3F6FB] dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl z-10 max-h-[95vh] flex flex-col overflow-hidden border border-slate-200/80 dark:border-white/10 animate-slide-up transition-colors">
        
        {/* Mobile drag handle */}
        <div className="w-12 h-1 bg-slate-300 dark:bg-white/20 rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Soft Blue Atmospheric Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-[#111B2E]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 hover:bg-slate-50 flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>

          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
              {editingTransaction
                ? (isRefund ? t('editExpense', 'Edit Income') : t('editExpense', 'Edit Expense'))
                : (isRefund ? t('addIncome', 'Add Income / Refund') : t('addExpense', 'Add Expense'))}
            </h2>
            {miniSuccess && (
              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full animate-fade-in flex items-center gap-1">
                <Check size={11} strokeWidth={3} />
                <span>Saved</span>
              </span>
            )}
          </div>

          <div className="w-8" />
        </div>

        {/* Form Body - Ultra Compact Grid fitting completely inside 640px viewport */}
        <form noValidate onSubmit={(e) => handleSubmit(e, false)} className="flex-1 overflow-y-auto px-4 py-2.5 space-y-2.5">
          {error && (
            <div className="p-2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-xl text-red-600 dark:text-red-300 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Type Toggle: Expense vs Income / Refund (Finora Pill Switcher) */}
          <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#111B2E] p-1 rounded-full border border-slate-200/80 dark:border-white/10">
            <button
              type="button"
              onClick={() => setIsRefund(false)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-full font-semibold text-xs transition-all cursor-pointer ${!isRefund
                ? 'bg-[#1D72B8] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <Receipt size={13} />
              <span>{t('expense', 'Expense')}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsRefund(true)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-full font-semibold text-xs transition-all cursor-pointer ${isRefund
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <RotateCcw size={13} />
              <span>{t('incomeRefund', 'Income / Refund')}</span>
            </button>
          </div>

          {/* Centered Giant Amount Hero (Finora Video 00:31 Style) */}
          <div className="rounded-2xl px-3 py-3 bg-gradient-to-b from-[#DCEBFB]/70 to-white dark:from-[#13223d] dark:to-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs space-y-2 text-center">
            <div className="flex items-center justify-between">
              <span className="w-8" />
              <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Enter {t('amount', 'amount')}
              </label>
              {parseFloat(amount) > 0 ? (
                <button
                  type="button"
                  onClick={() => setAmount('')}
                  className="text-[10px] font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer w-8 text-right"
                >
                  Clear
                </button>
              ) : (
                <span className="w-8" />
              )}
            </div>

            <div className="flex items-center justify-center gap-1">
              <span className="text-2xl font-bold text-slate-400">
                {currency}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                required
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-40 bg-transparent text-center text-3xl sm:text-4xl font-extrabold text-[#0B1220] dark:text-white focus:outline-none tabular-nums placeholder:text-slate-300 dark:placeholder:text-slate-600"
              />
            </div>

            {/* Quick Amount Increment Pills */}
            <div className="flex items-center justify-center gap-1.5 pt-0.5 flex-wrap">
              {[100, 500, 1000, 2000].map((quickVal) => (
                <button
                  key={quickVal}
                  type="button"
                  onClick={() => handleQuickAddAmount(quickVal)}
                  className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 hover:border-[#1D72B8] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer active:scale-95 whitespace-nowrap"
                >
                  +{currency}{quickVal}
                </button>
              ))}
            </div>
          </div>

          {/* Category Selection: Finora 4-Col Grid (Selected turns Solid Blue #1D72B8) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                {t('category', 'Category')}
              </label>
              <button
                type="button"
                onClick={() => setShowAllCategories(!showAllCategories)}
                className="text-[10px] font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>{showAllCategories ? 'Less' : t('moreCategories', 'All Categories')}</span>
                {showAllCategories ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {quickCategories.slice(0, 8).map((cat) => {
                const isSelected = category === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => setCategory(cat.name)}
                    className={`flex flex-col items-center justify-center py-2.5 px-1.5 rounded-2xl border text-center transition-all cursor-pointer active:scale-95 ${isSelected
                      ? 'border-[#1D72B8] bg-[#1D72B8] text-white shadow-sm'
                      : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111B2E] hover:border-blue-300 text-slate-700 dark:text-slate-300'
                      }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center mb-1 ${
                        isSelected ? 'bg-white/20 text-white' : ''
                      }`}
                      style={isSelected ? undefined : { backgroundColor: `${cat.color || '#1D72B8'}15` }}
                    >
                      <CategoryIcon name={cat.name} icon={cat.icon} color={isSelected ? '#FFFFFF' : (cat.color || '#1D72B8')} size={15} />
                    </div>
                    <span className={`text-[10px] font-semibold truncate max-w-full ${isSelected ? 'text-white' : ''}`}>
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Expandable Full Category Drawer */}
            {showAllCategories && (
              <div className="p-3 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 space-y-2 animate-fade-in mt-1.5">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search for Categories..."
                    value={searchCat}
                    onChange={(e) => setSearchCat(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-[#0B1220] border border-slate-200 dark:border-white/15 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {filteredCategories.map((c) => (
                    <button
                      key={c.id || c.name}
                      type="button"
                      onClick={() => {
                        setCategory(c.name);
                        setShowAllCategories(false);
                      }}
                      className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold truncate text-left border cursor-pointer ${
                        category === c.name
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Payment Mode Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block px-0.5">
              {t('paymentMode', 'Payment Mode')} *
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'UPI', label: 'UPI', icon: Send },
                { id: 'Cash', label: 'Cash', icon: Banknote },
                { id: 'Credit Card', label: 'Card', icon: CreditCard },
                { id: 'Net Banking', label: 'Bank', icon: Landmark }
              ].map((mode) => {
                const Icon = mode.icon;
                const isSelected = paymentMode === mode.id || (mode.id === 'Credit Card' && paymentMode === 'Debit Card');
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setPaymentMode(mode.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-1 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${isSelected
                      ? 'bg-[#132242] dark:bg-blue-600 border-[#132242] dark:border-blue-600 text-white shadow-xs'
                      : 'bg-white dark:bg-[#111B2E] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-blue-300'
                      }`}
                  >
                    <Icon size={13} className={isSelected ? 'text-white' : 'text-slate-500'} />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Description Side-by-Side (Aligned) */}
          <div className="grid grid-cols-2 gap-2.5 items-end">
            <div className="min-w-0">
              <div className="flex items-center justify-between mb-1 px-0.5 min-h-[18px]">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  {t('date', 'Date')} *
                </label>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetQuickDate(0)}
                    className="text-[10px] font-semibold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {t('today', 'Today')}
                  </button>
                  <span className="text-[10px] text-slate-400">·</span>
                  <button
                    type="button"
                    onClick={() => handleSetQuickDate(1)}
                    className="text-[10px] font-semibold text-slate-500 hover:underline cursor-pointer"
                  >
                    {t('yesterday', 'Yest.')}
                  </button>
                </div>
              </div>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-9 px-2.5 bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1D72B8]/40"
              />
            </div>

            <div className="min-w-0">
              <label className="flex items-center min-h-[18px] text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1 px-0.5">
                {t('description', 'Description')}
              </label>
              <input
                type="text"
                placeholder={t('notesPlaceholder', 'e.g. Coffee, Metro...')}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full h-9 px-3 bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-white/10 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#1D72B8]/40"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-2 pb-1">
            {!editingTransaction && (
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSubmit(e, true)}
                className="flex-1 py-2.5 bg-white hover:bg-slate-50 dark:bg-[#111B2E] dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-full font-semibold text-xs transition-all flex items-center justify-center gap-1.5 border border-slate-200/80 dark:border-white/10 cursor-pointer active:scale-98"
              >
                <Plus size={14} strokeWidth={2.5} />
                <span>{t('addAnother', 'Add Another')}</span>
              </button>
            )}

            <button
              type="submit"
              disabled={saving}
              className={`w-full py-2.5 bg-[#1D72B8] hover:bg-[#19629E] text-white rounded-full font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 ${
                editingTransaction ? 'w-full' : 'flex-1'
              }`}
            >
              <Check size={15} strokeWidth={2.5} />
              <span>
                {saving
                  ? 'Saving...'
                  : editingTransaction
                    ? (isRefund ? t('saveIncome', 'Update Income') : t('saveExpense', 'Update Expense'))
                    : (isRefund ? t('saveIncome', 'Save Transaction') : t('saveExpense', 'Save Transaction'))}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Check,
  Pause,
  Play,
  Trash2,
  Pencil,
  Sparkles,
  CalendarClock
} from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import CustomDropdown from './CustomDropdown';
import {
  getRecurringSubscriptions,
  saveRecurringSubscription,
  deleteRecurringSubscription,
  toggleSubscriptionStatus,
  calculateMonthlyBurnRate,
  getUpcomingRenewals,
  recordBillPaymentAsExpense,
  calculateNextDueDate,
  detectRecurringPatterns,
  dismissRecurringPattern
} from '../services/recurringExpensesService';
import { getLocalTransactions } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function RecurringSubscriptionsModal({
  isOpen,
  onClose,
  formatCurrency = (v) => `₹${Number(v || 0).toLocaleString('en-IN')}`,
  categories = [],
  onRefreshAll = null
}) {
  const { showToast } = useToast();
  const [subscriptions, setSubscriptions] = useState([]);
  const [dismissedKeys, setDismissedKeys] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editingSub, setEditingSub] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = React.useRef(false);

  const [formName, setFormName] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formCategory, setFormCategory] = useState('Subscriptions');
  const [formFrequency, setFormFrequency] = useState('monthly');
  const [formBillingDay, setFormBillingDay] = useState(1);
  const [formPaymentMethod, setFormPaymentMethod] = useState('UPI');

  useEffect(() => {
    if (isOpen) {
      setSubscriptions(getRecurringSubscriptions());
      setShowForm(false);
      setEditingSub(null);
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

  useEffect(() => {
    const handleUpdate = (e) => {
      if (e.detail?.subscriptions) {
        setSubscriptions(e.detail.subscriptions);
      } else {
        setSubscriptions(getRecurringSubscriptions());
      }
    };
    window.addEventListener('recurring_subscriptions_updated', handleUpdate);
    return () => window.removeEventListener('recurring_subscriptions_updated', handleUpdate);
  }, []);

  const burnRate = useMemo(() => calculateMonthlyBurnRate(subscriptions), [subscriptions]);
  const upcomingRenewals = useMemo(() => getUpcomingRenewals(subscriptions, 7), [subscriptions]);

  const handleStartAdd = () => {
    setEditingSub(null);
    setFormName('');
    setFormAmount('');
    setFormCategory(categories[0]?.name || 'Subscriptions');
    setFormFrequency('monthly');
    setFormBillingDay(new Date().getDate());
    setFormPaymentMethod('UPI');
    setShowForm(true);
  };

  const handleStartEdit = (sub) => {
    setEditingSub(sub);
    setFormName(sub.name || '');
    setFormAmount(sub.amount || '');
    setFormCategory(sub.category || 'Subscriptions');
    setFormFrequency(sub.frequency || 'monthly');
    setFormBillingDay(sub.billingDay || 1);
    setFormPaymentMethod(sub.paymentMethod || 'UPI');
    setShowForm(true);
  };

  const handleSaveForm = (e) => {
    e.preventDefault();
    if (!formName.trim()) {
      showToast('Please enter a bill name', 'error');
      return;
    }
    const numAmount = parseFloat(formAmount);
    if (isNaN(numAmount) || numAmount <= 0) {
      showToast('Please enter a valid amount', 'error');
      return;
    }

    saveRecurringSubscription({
      id: editingSub ? editingSub.id : undefined,
      name: formName.trim(),
      amount: numAmount,
      category: formCategory,
      frequency: formFrequency,
      billingDay: parseInt(formBillingDay, 10) || 1,
      paymentMethod: formPaymentMethod,
      status: editingSub ? editingSub.status : 'active',
      nextDueDate: calculateNextDueDate(formFrequency, formBillingDay)
    });

    showToast(editingSub ? 'Bill updated' : 'Recurring bill added', 'success');
    setShowForm(false);
    setEditingSub(null);
  };

  const handleTogglePause = (subId) => {
    const updated = toggleSubscriptionStatus(subId);
    const sub = updated.find((s) => s.id === subId);
    showToast(sub?.status === 'paused' ? 'Paused' : 'Resumed', 'info');
  };

  const handleDelete = (subId, name) => {
    deleteRecurringSubscription(subId);
    showToast(`Removed "${name}"`, 'success');
  };

  const handleLogExpense = async (sub) => {
    if (submittingRef.current || isSubmitting) return;
    try {
      submittingRef.current = true;
      setIsSubmitting(true);
      await recordBillPaymentAsExpense(sub);
      showToast(`Logged ${formatCurrency(sub.amount)} for "${sub.name}"`, 'success');
      if (onRefreshAll) onRefreshAll();
    } catch {
      showToast('Failed to log bill payment', 'error');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const suggestions = !showForm
    ? detectRecurringPatterns(getLocalTransactions(), subscriptions).filter(
        (p) => !dismissedKeys.includes(p.patternKey)
      )
    : [];

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="recurring-subscriptions-modal"
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        className="relative z-10 w-full sm:max-w-md max-h-[88dvh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Drag Handle + Header */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Recurring &amp; Bills</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums" data-testid="monthly-burn-rate-amount">
                {formatCurrency(burnRate.monthlyTotal)}/mo · {burnRate.activeCount} active
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="btn-add-subscription"
                onClick={() => (showForm ? setShowForm(false) : handleStartAdd())}
                className="px-3 py-1.5 rounded-full bg-[#1D72B8] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} />
                <span>{showForm ? 'Cancel' : 'Add Bill'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Modal"
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {showForm ? (
            <form
              onSubmit={handleSaveForm}
              className="p-4 rounded-2xl bg-[#F4F7FB] dark:bg-[#162033] space-y-3"
            >
              <div className="text-sm font-bold text-[#0B1220] dark:text-white">
                {editingSub ? 'Edit Bill' : 'New Recurring Bill'}
              </div>

              <input
                type="text"
                data-testid="input-sub-name"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Bill name (e.g., Netflix, Rent, Wi-Fi)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 text-sm text-[#0B1220] dark:text-white"
                required
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  data-testid="input-sub-amount"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 text-sm text-[#0B1220] dark:text-white"
                  required
                />
                <CustomDropdown
                  value={formFrequency}
                  onChange={setFormFrequency}
                  ariaLabel="Billing frequency"
                  className="w-full"
                  buttonClassName="rounded-xl bg-white dark:bg-[#0F172A] py-2.5 text-sm font-normal"
                  options={[
                    { value: 'monthly', label: 'Monthly' },
                    { value: 'yearly', label: 'Yearly' },
                    { value: 'weekly', label: 'Weekly' }
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min="1"
                  max={formFrequency === 'weekly' ? '7' : '31'}
                  data-testid="input-sub-billing-day"
                  value={formBillingDay}
                  onChange={(e) => setFormBillingDay(e.target.value)}
                  placeholder={formFrequency === 'weekly' ? 'Weekday (1-7)' : 'Day of month'}
                  className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-white/10 text-sm text-[#0B1220] dark:text-white"
                />
                <CustomDropdown
                  value={formPaymentMethod}
                  onChange={setFormPaymentMethod}
                  ariaLabel="Payment method"
                  className="w-full"
                  buttonClassName="rounded-xl bg-white dark:bg-[#0F172A] py-2.5 text-sm font-normal"
                  options={['UPI', 'Credit Card', 'Debit Card', 'NetBanking', 'Cash']}
                />
              </div>

              <CustomDropdown
                value={formCategory}
                onChange={setFormCategory}
                ariaLabel="Bill category"
                searchable
                className="w-full"
                buttonClassName="rounded-xl bg-white dark:bg-[#0F172A] py-2.5 text-sm font-normal"
                options={
                  categories.length > 0
                    ? categories.map((cat) => ({ value: cat.name, label: cat.name, color: cat.color }))
                    : ['Subscriptions', 'Utilities', 'Bills', 'Rent', 'Shopping']
                }
              />

              <button
                type="submit"
                data-testid="btn-save-subscription"
                className="w-full py-2.5 rounded-xl bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
              >
                {editingSub ? 'Update Bill' : 'Save Bill'}
              </button>
            </form>
          ) : (
            <>
              {upcomingRenewals.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                    Due within 7 days ({upcomingRenewals.length})
                  </div>
                  {upcomingRenewals.map((sub) => (
                    <div
                      key={sub.id}
                      data-testid={`upcoming-item-${sub.id}`}
                      className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">{sub.name}</div>
                        <div className="text-xs text-amber-700 dark:text-amber-300">
                          {sub.daysRemaining === 0 ? 'Due today' : `Due in ${sub.daysRemaining}d`} · {formatCurrency(sub.amount)}
                        </div>
                      </div>
                      <button
                        type="button"
                        data-testid={`btn-log-expense-${sub.id}`}
                        disabled={isSubmitting}
                        onClick={() => handleLogExpense(sub)}
                        className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold cursor-pointer shrink-0"
                      >
                        Mark Paid
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {suggestions.length > 0 && (
                <div className="space-y-2" data-testid="detected-recurring-banner">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA]">
                    <Sparkles size={13} />
                    <span>Detected from your spending</span>
                  </div>
                  {suggestions.map((sug) => (
                    <div
                      key={sug.patternKey}
                      className="p-3 rounded-2xl bg-[#F4F7FB] dark:bg-[#162033] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">{sug.name}</div>
                        <div className="text-xs text-slate-500 capitalize">
                          {formatCurrency(sug.amount)} · {sug.frequency}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const updated = saveRecurringSubscription({
                              name: sug.name,
                              amount: sug.amount,
                              category: sug.category,
                              frequency: sug.frequency,
                              billingDay: sug.billingDay,
                              paymentMethod: sug.paymentMethod,
                              status: 'active',
                              reminderDays: 5
                            });
                            setSubscriptions(updated);
                            showToast(`Tracking ${sug.name}`, 'success');
                          }}
                          className="px-3 py-1 rounded-full bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
                        >
                          Track
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            dismissRecurringPattern(sug.patternKey);
                            setDismissedKeys((prev) => [...prev, sug.patternKey]);
                          }}
                          className="px-2.5 py-1 rounded-full bg-white dark:bg-white/10 text-slate-500 text-xs font-semibold cursor-pointer"
                        >
                          Ignore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {subscriptions.length === 0 ? (
                <div className="py-8 text-center space-y-2.5">
                  <CalendarClock size={28} className="mx-auto text-[#1D72B8]" />
                  <p className="text-sm font-bold text-[#0B1220] dark:text-white">No recurring bills yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add rent, Wi-Fi, or subscriptions to track monthly bills.
                  </p>
                  <button
                    type="button"
                    onClick={handleStartAdd}
                    className="px-4 py-2 rounded-full bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
                  >
                    + Add Bill
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {subscriptions.map((sub) => {
                    const isPaused = sub.status === 'paused';
                    return (
                      <div
                        key={sub.id}
                        data-testid={`subscription-item-${sub.id}`}
                        className={`p-3.5 rounded-2xl bg-[#F4F7FB] dark:bg-[#162033] space-y-2.5 ${
                          isPaused ? 'opacity-60' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#1D72B8]/10 flex items-center justify-center shrink-0">
                              <CategoryIcon name={sub.category || 'Bills'} color="#1D72B8" size={16} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                                {sub.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {isPaused ? 'Paused' : `Next ${sub.nextDueDate || 'Auto'}`} · {sub.paymentMethod || 'UPI'}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                              {formatCurrency(sub.amount)}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              /{sub.frequency === 'yearly' ? 'yr' : sub.frequency === 'weekly' ? 'wk' : 'mo'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-200/60 dark:border-white/5">
                          {!isPaused && (
                            <button
                              type="button"
                              data-testid={`btn-log-expense-${sub.id}`}
                              disabled={isSubmitting}
                              onClick={() => handleLogExpense(sub)}
                              className="px-2.5 py-1 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check size={12} />
                              <span>Log Paid</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleStartEdit(sub)}
                            className="px-2.5 py-1 rounded-xl bg-white dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil size={11} />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`btn-toggle-pause-${sub.id}`}
                            onClick={() => handleTogglePause(sub.id)}
                            className="px-2.5 py-1 rounded-xl bg-white dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            {isPaused ? <Play size={11} /> : <Pause size={11} />}
                            <span>{isPaused ? 'Resume' : 'Pause'}</span>
                          </button>
                          <button
                            type="button"
                            data-testid={`btn-delete-sub-${sub.id}`}
                            onClick={() => handleDelete(sub.id, sub.name)}
                            aria-label={`Delete ${sub.name}`}
                            className="ml-auto p-1.5 rounded-xl text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

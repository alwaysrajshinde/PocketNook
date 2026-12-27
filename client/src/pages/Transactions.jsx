import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, Filter, Calendar, Edit2, Trash2,
  ChevronLeft, ChevronRight, ChevronDown, X, AlertCircle, Check, CheckSquare
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import CustomDropdown from '../components/CustomDropdown';
import { getTransactions } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { getLocalMonthKey } from '../utils/localDate';

export default function Transactions({
  selectedMonth,
  categories = [],
  availableMonths = [],
  onEditTransaction,
  onDeleteTransaction,
  formatCurrency,
  onSelectMonth,
  onOpenImport,
  isMobileScreen = false,
  hideHeader = false,
  initialCategoryFilter = null,
  onClearInitialCategoryFilter
}) {
  const { showToast } = useToast();
  const { t } = useLanguage();
  const [transactionsData, setTransactionsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const defaultMonth = getLocalMonthKey();
  const [monthFilter, setMonthFilter] = useState(() => selectedMonth || defaultMonth);
  const [categoryFilter, setCategoryFilter] = useState(() => initialCategoryFilter || 'all');

  useEffect(() => {
    if (initialCategoryFilter && initialCategoryFilter !== 'all') {
      setCategoryFilter(initialCategoryFilter);
      setPage(1);
      if (onClearInitialCategoryFilter) onClearInitialCategoryFilter();
    }
  }, [initialCategoryFilter]);
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'expense' | 'income'
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [detailTx, setDetailTx] = useState(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const longPressRef = useRef({ timer: null, startX: 0, startY: 0, fired: false });

  const startLongPress = (id, e) => {
    if (selectionMode) return;
    if (longPressRef.current.timer) clearTimeout(longPressRef.current.timer);
    longPressRef.current = {
      timer: setTimeout(() => {
        longPressRef.current.fired = true;
        setSelectionMode(true);
        setSelectedIds(new Set([String(id)]));
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          try { navigator.vibrate(14); } catch {}
        }
      }, 450),
      startX: e.clientX || 0,
      startY: e.clientY || 0,
      fired: false
    };
  };

  const moveLongPress = (e) => {
    const lp = longPressRef.current;
    if (!lp.timer) return;
    if (Math.abs((e.clientX || 0) - lp.startX) > 10 || Math.abs((e.clientY || 0) - lp.startY) > 10) {
      clearTimeout(lp.timer);
      lp.timer = null;
    }
  };

  const cancelLongPress = () => {
    if (longPressRef.current.timer) {
      clearTimeout(longPressRef.current.timer);
      longPressRef.current.timer = null;
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const recentlyDeletedRef = useRef(new Set());

  const loadTransactions = async (background = false) => {
    try {
      if (!background) setLoading(true);
      const data = await getTransactions({
        month: monthFilter && monthFilter !== 'all' ? monthFilter : undefined,
        category: categoryFilter && categoryFilter !== 'all' ? categoryFilter : undefined,
        payment_mode: paymentFilter && paymentFilter !== 'all' ? paymentFilter : undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 40
      });
      if (data) {
        // Filter out any recently deleted records to prevent in-flight resurrection / shuffle
        if (Array.isArray(data.transactions)) {
          data.transactions = data.transactions.filter(t => !recentlyDeletedRef.current.has(String(t.id)));
        }
        if (Array.isArray(data.grouped)) {
          data.grouped = data.grouped.map(group => ({
            ...group,
            transactions: (group.transactions || []).filter(t => !recentlyDeletedRef.current.has(String(t.id)))
          })).filter(group => group.transactions.length > 0);
        }
        setTransactionsData(data);
      }
    } catch (err) {
      console.error('Error loading transactions:', err);
    } finally {
      if (!background) setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [monthFilter, categoryFilter, paymentFilter, debouncedSearch, page]);

  // Listen for local/offline updates from other components
  useEffect(() => {
    const handleLocalUpdate = (e) => {
      // If update was triggered by our own in-flight deletion, avoid re-fetch shuffle
      if (e?.detail?.action === 'delete') {
        return;
      }
      loadTransactions(true);
    };
    window.addEventListener('expense_tracker_updated', handleLocalUpdate);
    return () => window.removeEventListener('expense_tracker_updated', handleLocalUpdate);
  }, [monthFilter, categoryFilter, paymentFilter, debouncedSearch, page]);

  const handleDelete = async (id) => {
    if (deletingId) return; // Prevent duplicate clicks
    const prevData = transactionsData;
    recentlyDeletedRef.current.add(String(id));

    // Optimistic UI update: Remove immediately from state without reloading page
    if (transactionsData && transactionsData.transactions) {
      const removedTx = transactionsData.transactions.find(t => String(t.id) === String(id));
      const updatedTxs = transactionsData.transactions.filter(t => String(t.id) !== String(id));
      const amountDiff = removedTx ? (parseFloat(removedTx.amount) || 0) : 0;

      const updatedGrouped = (transactionsData.grouped || []).map(group => {
        const filteredGroupTxs = group.transactions.filter(t => String(t.id) !== String(id));
        const groupTotal = filteredGroupTxs.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        return {
          ...group,
          total: groupTotal,
          transactions: filteredGroupTxs
        };
      }).filter(group => group.transactions.length > 0);

      setTransactionsData({
        ...transactionsData,
        transactions: updatedTxs,
        grouped: updatedGrouped,
        total_count: Math.max(0, (transactionsData.total_count || 1) - 1),
        total_amount: Math.max(0, (transactionsData.total_amount || 0) - amountDiff)
      });
    }

    setDeletingId(id);
    setDeleteConfirmId(null);

    try {
      await onDeleteTransaction(id);
      showToast('Transaction deleted successfully', 'success');
      // Notice: Do NOT call loadTransactions(true) here!
      // The optimistic deletion already accurately and cleanly updated local state and storage.
      // Re-querying in the middle of network completion caused the visual jump/shuffle.
    } catch (err) {
      recentlyDeletedRef.current.delete(String(id));
      // Rollback to previous data on failure
      setTransactionsData(prevData);
      showToast(err.message || 'Failed to delete transaction', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const toggleSelectId = (id) => {
    const key = String(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const getVisibleIds = () => {
    const ids = [];
    (transactionsData?.grouped || []).forEach((group) => {
      (group.transactions || []).forEach((tx) => {
        const isCredit = Boolean(tx.amount < 0 || tx.is_refund);
        if (typeFilter === 'expense' && isCredit) return;
        if (typeFilter === 'income' && !isCredit) return;
        ids.push(String(tx.id));
      });
    });
    return ids;
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = getVisibleIds();
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  };

  const handleBulkDelete = async () => {
    if (bulkDeleting || selectedIds.size === 0) return;
    const idsToDelete = [...selectedIds];
    const idSet = new Set(idsToDelete);
    const prevData = transactionsData;

    idsToDelete.forEach((id) => recentlyDeletedRef.current.add(id));

    if (transactionsData && transactionsData.transactions) {
      let removedAmount = 0;
      const updatedTxs = transactionsData.transactions.filter((t) => {
        if (idSet.has(String(t.id))) {
          removedAmount += parseFloat(t.amount) || 0;
          return false;
        }
        return true;
      });

      const updatedGrouped = (transactionsData.grouped || []).map((group) => {
        const filteredGroupTxs = group.transactions.filter((t) => !idSet.has(String(t.id)));
        const groupTotal = filteredGroupTxs.reduce((sum, t) => sum + (parseFloat(t.amount) || 0), 0);
        return {
          ...group,
          total: groupTotal,
          transactions: filteredGroupTxs
        };
      }).filter((group) => group.transactions.length > 0);

      setTransactionsData({
        ...transactionsData,
        transactions: updatedTxs,
        grouped: updatedGrouped,
        total_count: Math.max(0, (transactionsData.total_count || idsToDelete.length) - idsToDelete.length),
        total_amount: Math.max(0, (transactionsData.total_amount || 0) - removedAmount)
      });
    }

    setBulkDeleting(true);
    setBulkDeleteConfirm(false);

    try {
      for (const id of idsToDelete) {
        await onDeleteTransaction(id);
      }
      showToast(`Deleted ${idsToDelete.length} transaction${idsToDelete.length > 1 ? 's' : ''}`, 'success');
      setSelectedIds(new Set());
      setSelectionMode(false);
    } catch (err) {
      idsToDelete.forEach((id) => recentlyDeletedRef.current.delete(id));
      setTransactionsData(prevData);
      showToast(err.message || 'Failed to delete selected transactions', 'error');
    } finally {
      setBulkDeleting(false);
    }
  };

  const formatDateHeader = (dateStr) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-');
    const dt = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const formatted = dt.toLocaleDateString('default', { day: 'numeric', month: 'short', year: 'numeric' });
    if (dateStr === todayStr) {
      return `Today · ${formatted}`;
    }
    return formatted;
  };

  const formatMonthName = (monthKey) => {
    if (!monthKey || monthKey === 'all') return 'All Months';
    const [year, month] = monthKey.split('-');
    const date = new Date(parseInt(year), parseInt(month) - 1, 1);
    return date.toLocaleString('default', { month: 'short', year: 'numeric' });
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Header (Shown on standalone desktop; hidden when embedded or on mobile) */}
      {!hideHeader && (
        <div className="hidden lg:flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t('transactions', 'Transactions')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {transactionsData?.total_count || 0} {t('entriesFound', 'entries found')} · {t('totalNetSpend', 'Total Net Spend')}: <strong className="text-slate-900 dark:text-white">{formatCurrency(transactionsData?.total_amount || 0)}</strong>
            </p>
          </div>
        </div>
      )}

      {/* Compact Summary + Type Filter Strip */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
          {[
            { id: 'all', label: 'All' },
            { id: 'expense', label: 'Expense' },
            { id: 'income', label: 'Income' }
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setTypeFilter(pill.id)}
              className={`px-3.5 min-h-[36px] py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                typeFilter === pill.id
                  ? 'bg-[#1D72B8] text-white shadow-xs'
                  : 'bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-blue-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            {transactionsData?.total_count || 0} {t('entriesFound', 'entries')} · {formatCurrency(transactionsData?.total_amount || 0)}
          </span>
          {(transactionsData?.transactions?.length || 0) > 0 && (
            <button
              type="button"
              data-testid="tx-select-mode-btn"
              onClick={() => {
                setSelectionMode((prev) => !prev);
                setSelectedIds(new Set());
              }}
              className={`px-3 min-h-[36px] py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                selectionMode
                  ? 'bg-[#0B1220] text-white dark:bg-white dark:text-[#0B1220]'
                  : 'bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-[#1D72B8]'
              }`}
            >
              <CheckSquare size={12} />
              <span>{selectionMode ? 'Done' : 'Select'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Clean Search Pill + Collapsible Filters (Mobile-First, Inline on Desktop) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs focus-within:border-[#1D72B8]/40 focus-within:ring-4 focus-within:ring-[#1D72B8]/10 transition-all">
            <span className="w-7 h-7 rounded-xl bg-[#1D72B8]/10 dark:bg-[#60A5FA]/15 text-[#1D72B8] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <Search size={14} strokeWidth={2.4} />
            </span>
            <input
              type="text"
              placeholder={t('searchPlaceholder', 'Search expenses, category...')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear Search"
                className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`lg:hidden h-11 px-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer flex-shrink-0 shadow-xs ${
              showFilters || categoryFilter !== 'all' || paymentFilter !== 'all' || monthFilter !== defaultMonth
                ? 'bg-[#1D72B8] border-[#1D72B8] text-white'
                : 'bg-white dark:bg-[#111B2E] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Filter size={13} />
            <span>Filter</span>
          </button>
        </div>

        {/* Dropdown Filters (Collapsible on mobile, always visible on desktop) */}
        <div className={`${showFilters ? 'grid' : 'hidden lg:grid'} grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white dark:bg-[#111B2E] rounded-2xl p-3 border border-slate-200/80 dark:border-white/10 shadow-xs animate-fade-in`}>
          <CustomDropdown
            value={monthFilter}
            onChange={(val) => {
              setMonthFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'all', label: t('allMonths', 'All Months') },
              ...availableMonths.map((m) => ({ value: m, label: formatMonthName(m) }))
            ]}
            icon={Calendar}
            ariaLabel="Select Month Filter"
            className="w-full"
          />

          <CustomDropdown
            value={categoryFilter}
            onChange={(val) => {
              setCategoryFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'all', label: t('allCategories', 'All Categories') },
              ...categories.map((c) => ({
                value: c.name,
                label: c.name,
                color: c.color
              }))
            ]}
            searchable={true}
            ariaLabel="Select Category Filter"
            className="w-full"
          />

          <CustomDropdown
            value={paymentFilter}
            onChange={(val) => {
              setPaymentFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'all', label: t('allModes', 'All Modes') },
              { value: 'UPI', label: 'UPI' },
              { value: 'Cash', label: 'Cash' },
              { value: 'Credit Card', label: 'Credit Card' },
              { value: 'Debit Card', label: 'Debit Card' },
              { value: 'Net Banking', label: 'Net Banking' }
            ]}
            ariaLabel="Select Payment Mode Filter"
            className="w-full"
          />
        </div>

        {/* 1-Tap Active Filters Reset */}
        {(search || categoryFilter !== 'all' || paymentFilter !== 'all' || monthFilter !== defaultMonth) && (
          <div className="flex items-center justify-between px-1 text-xs animate-fade-in">
            <span className="text-[11px] font-semibold text-[#1D72B8] dark:text-blue-400">
              Active filters applied
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setPaymentFilter('all');
                setMonthFilter(defaultMonth);
                setPage(1);
              }}
              className="text-[11px] font-bold text-[#1D72B8] dark:text-blue-400 hover:underline cursor-pointer"
            >
              Reset All
            </button>
          </div>
        )}
      </div>

      {/* Transaction List Grouped By Date */}
      {loading ? (
        <div className="p-12 text-center text-xs text-slate-400">
          Loading transactions...
        </div>
      ) : transactionsData?.grouped?.length === 0 ? (
        <div className="bg-white dark:bg-[#111B2E] rounded-2xl p-10 border border-slate-200/80 dark:border-white/10 text-center space-y-2">
          <AlertCircle size={32} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('noTransactions', 'No matching transactions')}</p>
          <p className="text-xs text-slate-400">Try adjusting your filters or search terms</p>
        </div>
      ) : (
        <div className="space-y-4">
          {transactionsData?.grouped?.map((group) => {
            const visibleTxs = (group.transactions || []).filter((tx) => {
              const isCredit = Boolean(tx.amount < 0 || tx.is_refund);
              if (typeFilter === 'expense') return !isCredit;
              if (typeFilter === 'income') return isCredit;
              return true;
            });
            if (visibleTxs.length === 0) return null;
            return (
            <div key={group.date} className="space-y-2">
              {/* Clean Day Header with Daily Total */}
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {formatDateHeader(group.date)}
                </span>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full tabular-nums ${group.total < 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200'
                  }`}>
                  {group.total < 0 ? `+${formatCurrency(Math.abs(group.total))}` : `-${formatCurrency(group.total)}`}
                </span>
              </div>

              {/* Crisp White Transaction Cards */}
              <div className="bg-white dark:bg-[#111B2E] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                {visibleTxs.map((tx) => {
                  const isRefund = Boolean(tx.amount < 0 || tx.is_refund);
                  const isIncome = Boolean(isRefund && (tx.category?.toLowerCase() === 'income' || /income|salary|freelance|cashback/i.test(tx.description || '')));
                  const isSelected = selectedIds.has(String(tx.id));
                  return (
                    <div
                      key={tx.id}
                      onPointerDown={(e) => startLongPress(tx.id, e)}
                      onPointerMove={moveLongPress}
                      onPointerUp={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onContextMenu={(e) => {
                        if (!selectionMode) {
                          e.preventDefault();
                          setSelectionMode(true);
                          setSelectedIds(new Set([String(tx.id)]));
                        }
                      }}
                      onClick={() => {
                        if (longPressRef.current.fired) {
                          longPressRef.current.fired = false;
                          return;
                        }
                        if (selectionMode) toggleSelectId(tx.id);
                        else setDetailTx(tx);
                      }}
                      className={`flex items-center justify-between group px-3.5 py-3 transition-colors cursor-pointer select-none ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/35'
                          : 'hover:bg-slate-50/70 dark:hover:bg-white/5'
                      }`}
                    >
                      {/* Left: Optional Checkbox + Icon & Details */}
                      <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                        {selectionMode && (
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center border flex-shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-[#1D72B8] border-[#1D72B8] text-white'
                                : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                            }`}
                          >
                            {isSelected && <Check size={11} strokeWidth={3} />}
                          </span>
                        )}
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: `${tx.color || '#2563EB'}15` }}
                        >
                          <CategoryIcon name={tx.category} icon={tx.icon} color={tx.color || '#2563EB'} size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {tx.description || tx.category}
                            </span>
                            {isRefund && (
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                                isIncome
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                  : 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300'
                              }`}>
                                {isIncome ? 'Income' : 'Refund'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 truncate">
                            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate">
                              {tx.category}
                            </span>
                            <span className="text-[10px] text-slate-300 dark:text-slate-600">·</span>
                            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-white/10 px-1.5 py-0.5 rounded flex-shrink-0">
                              {tx.payment_mode}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Amount & Actions */}
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
                        <span className={`text-sm font-bold tracking-tight tabular-nums text-right ${isRefund
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                          }`}>
                          {isRefund ? `+${formatCurrency(Math.abs(tx.amount))}` : `-${formatCurrency(tx.amount)}`}
                        </span>

                        <div className="hidden lg:flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-0.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditTransaction(tx);
                            }}
                            title="Edit"
                            aria-label={`Edit ${tx.description || tx.category}`}
                            className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteConfirmId(tx.id);
                            }}
                            title="Delete"
                            aria-label={`Delete ${tx.description || tx.category}`}
                            className="p-1.5 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            );
          })}

          {/* Pagination Controls */}
          {transactionsData?.total_pages > 1 && (
            <div className="flex items-center justify-between py-3 bg-white dark:bg-[#151226] px-5 rounded-2xl border border-slate-100 dark:border-white/10 shadow-xs transition-colors">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>

              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Page {page} of {transactionsData.total_pages}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(transactionsData.total_pages, p + 1))}
                disabled={page === transactionsData.total_pages}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1.5"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Transaction Details Sheet (Portaled to body for exact viewport alignment) */}
      {detailTx && (() => {
        const isCredit = Boolean(detailTx.amount < 0 || detailTx.is_refund);
        return createPortal(
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
            <div className="fixed inset-0" onClick={() => setDetailTx(null)} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Transaction Details"
              className="relative z-10 w-full max-w-md bg-white dark:bg-[#111B2E] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-200/80 dark:border-white/10 animate-slide-up max-h-[90dvh] overflow-y-auto"
              style={{ overscrollBehavior: 'contain' }}
            >
              {/* Soft Blue Top Header */}
              <div className="soft-blue-atmosphere px-5 pt-4 pb-6 text-center space-y-2.5 relative">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setDetailTx(null)}
                    aria-label="Close Details"
                    className="w-8 h-8 rounded-full bg-white/85 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-white cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">Details</span>
                  <div className="w-8 h-8" />
                </div>

                <div
                  className="w-14 h-14 mx-auto rounded-2xl bg-white dark:bg-[#0B1220] shadow-sm flex items-center justify-center border border-slate-200/60 dark:border-white/10"
                >
                  <CategoryIcon name={detailTx.category} icon={detailTx.icon} color={detailTx.color || '#1D72B8'} size={24} />
                </div>

                <div className="px-2">
                  <h3 className="text-base font-bold text-[#0B1220] dark:text-white break-words">
                    {detailTx.description || detailTx.category}
                  </h3>
                  <div className={`text-3xl font-extrabold tracking-tight tabular-nums mt-1 ${
                    isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B1220] dark:text-white'
                  }`}>
                    {isCredit ? `+${formatCurrency(Math.abs(detailTx.amount))}` : `-${formatCurrency(detailTx.amount)}`}
                  </div>
                  <span className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                    ✓ Recorded
                  </span>
                </div>
              </div>

              {/* Clean Key-Value Details */}
              <div className="p-5 pb-7 sm:pb-5 space-y-4">
                <div className="rounded-2xl bg-slate-50/80 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 divide-y divide-slate-200/60 dark:divide-white/5 text-xs">
                  <div className="flex items-center justify-between px-4 py-3 gap-4">
                    <span className="text-slate-500 dark:text-slate-400 flex-shrink-0">Category</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{detailTx.category}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3 gap-4">
                    <span className="text-slate-500 dark:text-slate-400 flex-shrink-0">Date</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{formatDateHeader(detailTx.date)}</span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3 gap-4">
                    <span className="text-slate-500 dark:text-slate-400 flex-shrink-0">Payment</span>
                    <span className="font-semibold text-slate-900 dark:text-white text-right">{detailTx.payment_mode || 'UPI'}</span>
                  </div>
                  {detailTx.description && (
                    <div className="flex items-start justify-between px-4 py-3 gap-4">
                      <span className="text-slate-500 dark:text-slate-400 flex-shrink-0">Note</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-right break-words max-w-[65%]">{detailTx.description}</span>
                    </div>
                  )}
                </div>

                {/* Actions: Trash + Full-width Edit Transaction */}
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailTx.id;
                      setDetailTx(null);
                      setDeleteConfirmId(id);
                    }}
                    aria-label="Delete Transaction"
                    className="w-11 h-11 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 flex items-center justify-center flex-shrink-0 cursor-pointer transition-colors"
                  >
                    <Trash2 size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tx = detailTx;
                      setDetailTx(null);
                      onEditTransaction(tx);
                    }}
                    className="flex-1 h-11 rounded-full bg-[#1D72B8] hover:bg-[#19629E] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
                  >
                    <Edit2 size={15} />
                    <span>Edit Transaction</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Floating Multi-Select Bulk Action Bar */}
      {selectionMode && createPortal(
        <div
          data-testid="tx-bulk-bar"
          className="fixed bottom-20 lg:bottom-6 left-4 right-4 max-w-lg mx-auto z-50 bg-[#0B1220]/95 dark:bg-white/95 text-white dark:text-[#0B1220] backdrop-blur-xl rounded-full px-4 py-2.5 shadow-2xl border border-white/15 dark:border-slate-200 flex items-center justify-between gap-2 animate-slide-up"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold tabular-nums pl-1">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/15 dark:bg-slate-200/80 hover:bg-white/25 transition-colors cursor-pointer"
            >
              All
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              disabled={selectedIds.size === 0 || bulkDeleting}
              onClick={() => setBulkDeleteConfirm(true)}
              className="px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedIds(new Set());
              }}
              aria-label="Cancel Selection"
              className="w-8 h-8 rounded-full bg-white/10 dark:bg-slate-200/70 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Single Delete Confirmation Modal */}
      {deleteConfirmId && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setDeleteConfirmId(null)} />
          <div
            className="relative z-10 bg-white dark:bg-[#111B2E] rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/10 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Delete Transaction?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Are you sure you want to permanently delete this record? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                disabled={deletingId === deleteConfirmId}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {deletingId === deleteConfirmId ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Bulk Delete Confirmation Modal */}
      {bulkDeleteConfirm && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setBulkDeleteConfirm(false)} />
          <div
            className="relative z-10 bg-white dark:bg-[#111B2E] rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/10 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Delete {selectedIds.size} Transaction{selectedIds.size > 1 ? 's' : ''}?
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Are you sure you want to permanently delete the {selectedIds.size} selected record{selectedIds.size > 1 ? 's' : ''}? This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBulkDeleteConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {bulkDeleting ? 'Deleting...' : `Delete (${selectedIds.size})`}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

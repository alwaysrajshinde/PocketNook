import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Search, SlidersHorizontal, ListChecks, Edit2, Trash2,
  ChevronLeft, ChevronRight, ChevronDown, X, AlertCircle, Check, Plus
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import CustomDropdown from '../components/CustomDropdown';
import { getTransactions } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import { getLocalMonthKey } from '../utils/localDate';
import { getCycleDateRange, getCurrentCycleMonthKey, loadCycleStartDay, BUDGET_CYCLE_EVENT } from '../utils/budgetCycle';
import { IS_QA } from '../utils/appBrand';

export default function Transactions({
  selectedMonth,
  categories = [],
  availableMonths = [],
  onAddTransaction,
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [cycleStartDay, setCycleStartDay] = useState(() => loadCycleStartDay());
  useEffect(() => {
    const onCycleChange = (e) => {
      const nextCycle = e?.detail?.cycleStartDay || loadCycleStartDay();
      setCycleStartDay(nextCycle);
      setMonthFilter(getCurrentCycleMonthKey(nextCycle));
      setPage(1);
    };
    window.addEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
    return () => window.removeEventListener(BUDGET_CYCLE_EVENT, onCycleChange);
  }, []);

  const defaultMonth = getCurrentCycleMonthKey(cycleStartDay);
  const [monthFilter, setMonthFilter] = useState(() => selectedMonth || defaultMonth);

  useEffect(() => {
    if (selectedMonth) {
      setMonthFilter((prev) => (prev === selectedMonth ? prev : selectedMonth));
      setPage(1);
    }
  }, [selectedMonth]);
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
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showMonthModal, setShowMonthModal] = useState(false);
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
  }, [monthFilter, categoryFilter, paymentFilter, debouncedSearch, page, cycleStartDay]);

  useEffect(() => {
    const handleLocalUpdate = (e) => {
      if (e?.detail?.action === 'delete') return;
      loadTransactions(true);
    };
    window.addEventListener('expense_tracker_updated', handleLocalUpdate);
    return () => window.removeEventListener('expense_tracker_updated', handleLocalUpdate);
  }, [monthFilter, categoryFilter, paymentFilter, debouncedSearch, page]);

  const handleDelete = async (id) => {
    if (deletingId) return;
    const prevData = transactionsData;
    recentlyDeletedRef.current.add(String(id));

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
      showToast('Entry deleted', 'success');
    } catch (err) {
      recentlyDeletedRef.current.delete(String(id));
      setTransactionsData(prevData);
      showToast(err.message || 'Failed to delete entry', 'error');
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

  const visibleTransactions = useMemo(() => {
    const list = [];
    (transactionsData?.grouped || []).forEach((group) => {
      (group.transactions || []).forEach((tx) => {
        const isCredit = Boolean(tx.amount < 0 || tx.is_refund);
        if (typeFilter === 'expense' && isCredit) return;
        if (typeFilter === 'income' && !isCredit) return;
        list.push(tx);
      });
    });
    return list;
  }, [transactionsData, typeFilter]);

  const visibleIds = useMemo(() => visibleTransactions.map((t) => String(t.id)), [visibleTransactions]);

  const selectedTotal = useMemo(() => {
    return visibleTransactions.reduce((sum, t) => {
      if (!selectedIds.has(String(t.id))) return sum;
      return sum + Math.abs(parseFloat(t.amount) || 0);
    }, 0);
  }, [visibleTransactions, selectedIds]);

  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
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
      showToast(`Deleted ${idsToDelete.length} ${idsToDelete.length > 1 ? 'entries' : 'entry'}`, 'success');
      setSelectedIds(new Set());
      setSelectionMode(false);
    } catch (err) {
      idsToDelete.forEach((id) => recentlyDeletedRef.current.delete(id));
      setTransactionsData(prevData);
      showToast(err.message || 'Failed to delete selected entries', 'error');
    } finally {
      setBulkDeleting(false);
    }
  };

  const formatDateHeader = (dateStr) => {
    if (!dateStr) return '';
    const [y, m, d] = dateStr.split('-');
    const dt = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
    const today = new Date();
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yestStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const shortDate = dt.toLocaleDateString('default', { day: 'numeric', month: 'short' });
    if (dateStr === todayStr) return `Today · ${shortDate}`;
    if (dateStr === yestStr) return `Yesterday · ${shortDate}`;
    return dt.toLocaleDateString('default', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const formatMonthLabel = (monthKey, short = false) => {
    if (!monthKey || monthKey === 'all') return t('allMonths', 'All Months');
    const range = getCycleDateRange(monthKey, cycleStartDay);
    return short ? range.shortLabel : range.label;
  };

  // Ordered concrete months for stepping
  const concreteMonths = useMemo(() => {
    const set = new Set(availableMonths.filter((m) => m && m !== 'all'));
    if (defaultMonth) set.add(defaultMonth);
    if (monthFilter && monthFilter !== 'all') set.add(monthFilter);
    return Array.from(set).sort(); // ascending e.g. 2026-10, 2026-11, 2026-12
  }, [availableMonths, defaultMonth, monthFilter]);

  const stepMonth = (dir) => {
    if (concreteMonths.length === 0) return;
    const idx = concreteMonths.indexOf(monthFilter);
    const nextMonth = idx === -1
      ? concreteMonths[concreteMonths.length - 1]
      : concreteMonths[(idx + dir + concreteMonths.length) % concreteMonths.length];
    setMonthFilter(nextMonth);
    setPage(1);
    if (onSelectMonth) onSelectMonth(nextMonth);
  };

  const activeFilterCount = (categoryFilter !== 'all' ? 1 : 0) + (paymentFilter !== 'all' ? 1 : 0);

  return (
    <div className={isMobileScreen ? 'flex-1 min-h-0 flex flex-col' : 'space-y-3 pb-4'}>
      {/* Frozen Controls Band on Mobile so only the transaction list scrolls */}
      <div className={isMobileScreen ? 'shrink-0 -mx-4 px-4 pt-3 space-y-2.5 bg-[#F4F7FB] dark:bg-[#070B14]' : 'space-y-3'}>
      {/* Top Header: Swaps cleanly in Selection Mode */}
      {selectionMode ? (
        <div className="flex items-center justify-between gap-2 py-1" data-testid="tx-selection-header">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectionMode(false);
                setSelectedIds(new Set());
              }}
              aria-label="Exit selection"
              className="w-8 h-8 rounded-full bg-slate-200/70 dark:bg-white/10 flex items-center justify-center shrink-0 text-slate-700 dark:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight tabular-nums text-[#0B1220] dark:text-white truncate">
                {selectedIds.size} selected
              </div>
              {selectedIds.size > 0 && (
                <div className="text-[11px] font-bold tabular-nums text-[#1D72B8] dark:text-[#60A5FA] truncate">
                  {formatCurrency(selectedTotal)}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="px-3 py-1.5 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {allVisibleSelected ? 'Clear' : 'Select All'}
            </button>
            <button
              type="button"
              disabled={selectedIds.size === 0 || bulkDeleting}
              onClick={() => setBulkDeleteConfirm(true)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                selectedIds.size === 0
                  ? 'bg-rose-500/15 text-rose-400/50 cursor-not-allowed'
                  : 'bg-rose-500 hover:bg-rose-600 text-white shadow-xs cursor-pointer'
              }`}
            >
              <Trash2 size={13} />
              <span>Delete</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          {!hideHeader ? (
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0B1220] dark:text-white">
                Passbook
              </h1>
              {IS_QA && (
                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                  QA
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-0.5 -ml-1.5">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous Month"
                className="w-7 h-7 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 cursor-pointer transition-colors"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setShowMonthModal(true)}
                className="px-1.5 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/5 inline-flex items-center gap-1 text-[13px] font-extrabold tracking-tight text-[#0B1220] dark:text-white cursor-pointer transition-colors"
              >
                <span>{formatMonthLabel(monthFilter)}</span>
                <ChevronDown size={14} className="text-[#1D72B8] dark:text-[#60A5FA]" />
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next Month"
                className="w-7 h-7 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 cursor-pointer transition-colors"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search Passbook"
              className={`w-9 h-9 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-center justify-center shadow-xs cursor-pointer transition-all ${
                searchOpen || search ? 'ring-2 ring-[#1D72B8] text-[#1D72B8] dark:text-[#60A5FA]' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Search size={15} />
            </button>
            <button
              type="button"
              onClick={() => setShowFilterModal(true)}
              aria-label="Filter Passbook"
              className="relative w-9 h-9 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-center justify-center shadow-xs text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <SlidersHorizontal size={15} />
              {activeFilterCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#1D72B8] text-white text-[9px] font-bold flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>
            {visibleIds.length > 0 && (
              <button
                type="button"
                data-testid="tx-select-mode-btn"
                onClick={() => {
                  setSelectionMode(true);
                  setSelectedIds(new Set());
                }}
                aria-label="Select Entries"
                className="w-9 h-9 rounded-full bg-white dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 flex items-center justify-center shadow-xs text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <ListChecks size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Clean Canvas Month Selector (when header is shown separately or in selectionMode) */}
      {(!hideHeader || selectionMode) && (
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            aria-label="Previous Month"
            className="w-7 h-7 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 cursor-pointer transition-colors"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => setShowMonthModal(true)}
            className="px-2 py-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/5 inline-flex items-center gap-1 text-[13px] font-extrabold tracking-tight text-[#0B1220] dark:text-white cursor-pointer transition-colors"
          >
            <span>{formatMonthLabel(monthFilter)}</span>
            <ChevronDown size={14} className="text-[#1D72B8] dark:text-[#60A5FA]" />
          </button>
          <button
            type="button"
            onClick={() => stepMonth(1)}
            aria-label="Next Month"
            className="w-7 h-7 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 cursor-pointer transition-colors"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        {(search || categoryFilter !== 'all' || paymentFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setPaymentFilter('all');
              setPage(1);
            }}
            className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Reset filters
          </button>
        )}
      </div>
      )}

      {/* Expandable Search Bar */}
      {(searchOpen || search) && (
        <div className="flex items-center gap-2 bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 rounded-xl px-3 py-2.5 shadow-xs animate-fade-in">
          <Search size={15} className="text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus={searchOpen}
            placeholder={t('searchPlaceholder', 'Search merchant, category, or amount...')}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear Search"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Clean Underline Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-5">
          {[
            { id: 'all', label: 'All' },
            { id: 'expense', label: 'Money Out' },
            { id: 'income', label: 'Money In' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`pb-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === tab.id
                  ? 'border-[#1D72B8] text-[#1D72B8] dark:text-[#60A5FA]'
                  : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="pb-2.5 flex items-center gap-2.5">
          {hideHeader && !selectionMode && (search || categoryFilter !== 'all' || paymentFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setPaymentFilter('all');
                setPage(1);
              }}
              className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              Reset
            </button>
          )}
          <span className="text-[11px] font-bold tabular-nums text-slate-400">
            {visibleTransactions.length} {visibleTransactions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>
      </div>
      </div>

      {/* Edge-to-Edge Banking Passbook (Only this area scrolls on mobile) */}
      <div className={isMobileScreen ? 'flex-1 min-h-0 overflow-y-auto overscroll-y-contain -mx-4 px-4 pb-28 bg-[#F4F7FB] dark:bg-[#070B14]' : ''}>
      {loading ? (
        <div className="p-12 text-center text-xs font-medium text-slate-400">
          Loading passbook...
        </div>
      ) : visibleTransactions.length === 0 ? (
        <div className="mt-4 bg-white dark:bg-[#111B2E] rounded-2xl p-8 border border-slate-200/80 dark:border-white/10 text-center space-y-3 shadow-xs">
          <AlertCircle size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-[#0B1220] dark:text-white">
              {(search || categoryFilter !== 'all' || paymentFilter !== 'all' || typeFilter !== 'all')
                ? t('noTransactions', 'No matching entries')
                : `No entries in ${formatMonthLabel(monthFilter)} yet`}
            </p>
            <p className="text-xs text-slate-400">
              {(search || categoryFilter !== 'all' || paymentFilter !== 'all' || typeFilter !== 'all')
                ? 'Try adjusting or clearing your active filters'
                : 'Log your first transaction or view a previous month'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {(search || categoryFilter !== 'all' || paymentFilter !== 'all' || typeFilter !== 'all') ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('all');
                  setPaymentFilter('all');
                  setTypeFilter('all');
                  setPage(1);
                }}
                className="px-4 py-2 rounded-full bg-[#1D72B8] text-white text-xs font-bold cursor-pointer"
              >
                Clear Filters
              </button>
            ) : (
              <>
                {onAddTransaction && (
                  <button
                    type="button"
                    onClick={onAddTransaction}
                    className="px-4 py-2 rounded-full bg-[#1D72B8] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Log Entry</span>
                  </button>
                )}
                {monthFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => stepMonth(-1)}
                    className="px-4 py-2 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Previous Month
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="pt-3 space-y-3.5">
          {transactionsData?.grouped?.map((group) => {
            const visibleTxs = (group.transactions || []).filter((tx) => {
              const isCredit = Boolean(tx.amount < 0 || tx.is_refund);
              if (typeFilter === 'expense') return !isCredit;
              if (typeFilter === 'income') return isCredit;
              return true;
            });
            if (visibleTxs.length === 0) return null;

            const groupNet = visibleTxs.reduce((s, t) => s + (parseFloat(t.amount) || 0), 0);

            return (
              <div key={group.date} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    {formatDateHeader(group.date)}
                  </span>
                  <span className={`text-[11px] font-bold tabular-nums ${
                    groupNet < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
                  }`}>
                    {groupNet < 0 ? `+${formatCurrency(Math.abs(groupNet))}` : `-${formatCurrency(groupNet)}`}
                  </span>
                </div>

                <div className="bg-white dark:bg-[#111B2E] rounded-2xl border border-slate-200/90 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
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
                          className={`relative px-4 py-3.5 flex items-center gap-3 group cursor-pointer transition-colors select-none ${
                            isSelected
                              ? 'bg-[#1D72B8]/[0.08] dark:bg-[#1D72B8]/15'
                              : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.02]'
                          }`}
                        >
                          {isSelected && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[#1D72B8]" />
                          )}

                          {selectionMode && (
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border-[1.75px] shrink-0 transition-all ${
                                isSelected
                                  ? 'bg-[#1D72B8] border-[#1D72B8] text-white scale-105'
                                  : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                              }`}
                            >
                              {isSelected && <Check size={11} strokeWidth={3} />}
                            </span>
                          )}

                          <div
                            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${tx.color || '#1D72B8'}18` }}
                          >
                            <CategoryIcon name={tx.category} icon={tx.icon} color={tx.color || '#1D72B8'} size={16} />
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-bold text-[#0B1220] dark:text-white truncate">
                                {tx.description || tx.category}
                              </span>
                              <span className={`text-[13px] font-extrabold tabular-nums shrink-0 ${
                                isRefund ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B1220] dark:text-white'
                              }`}>
                                {isRefund ? `+${formatCurrency(Math.abs(tx.amount))}` : `-${formatCurrency(tx.amount)}`}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2 mt-0.5 text-[11px] text-slate-400">
                              <div className="flex items-center gap-1.5 min-w-0 truncate">
                                <span className="truncate">{tx.category}</span>
                                {isRefund && (
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                    isIncome
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                                      : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                                  }`}>
                                    {isIncome ? 'Income' : 'Refund'}
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] shrink-0 text-slate-400">
                                {tx.payment_mode || 'UPI'}
                              </span>
                            </div>
                          </div>

                          {/* Desktop hover quick actions */}
                          {!selectionMode && (
                            <div className="hidden lg:flex items-center opacity-0 group-hover:opacity-100 transition-opacity gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditTransaction(tx);
                                }}
                                title="Edit"
                                aria-label={`Edit ${tx.description || tx.category}`}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDeleteConfirmId(tx.id);
                                }}
                                title="Delete"
                                aria-label={`Delete ${tx.description || tx.category}`}
                                className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

          {/* Pagination Controls */}
          {transactionsData?.total_pages > 1 && (
            <div className="flex items-center justify-between py-2.5 bg-white dark:bg-[#111B2E] px-4 rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft size={14} />
                <span>Previous</span>
              </button>

              <span className="text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                Page {page} of {transactionsData.total_pages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(transactionsData.total_pages, p + 1))}
                disabled={page === transactionsData.total_pages}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-1 cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
      </div>

      {/* Centered Month Picker Modal */}
      {showMonthModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setShowMonthModal(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Select Month"
            className="relative z-10 w-full max-w-sm bg-white dark:bg-[#111B2E] rounded-3xl p-5 shadow-2xl border border-slate-200/80 dark:border-white/10 space-y-3 animate-scale-in max-h-[80dvh] overflow-y-auto"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Select Month</h3>
              <button
                type="button"
                onClick={() => setShowMonthModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-1.5">
              {[...concreteMonths].reverse().map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMonthFilter(m);
                    setPage(1);
                    setShowMonthModal(false);
                    if (onSelectMonth) onSelectMonth(m);
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold cursor-pointer transition-colors ${
                    monthFilter === m
                      ? 'bg-[#1D72B8] text-white'
                      : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{formatMonthLabel(m)}</span>
                  {monthFilter === m && <Check size={14} />}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMonthFilter('all');
                  setPage(1);
                  setShowMonthModal(false);
                }}
                className={`w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-xs font-bold cursor-pointer transition-colors ${
                  monthFilter === 'all'
                    ? 'bg-[#1D72B8] text-white'
                    : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                <span>{t('allMonths', 'All Months')}</span>
                {monthFilter === 'all' && <Check size={14} />}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Centered Filter Passbook Modal */}
      {showFilterModal && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setShowFilterModal(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filter Passbook"
            className="relative z-10 w-full max-w-sm bg-white dark:bg-[#111B2E] rounded-3xl p-5 shadow-2xl border border-slate-200/80 dark:border-white/10 space-y-4 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">Filter Passbook</h3>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Category
                </label>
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
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Payment Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 'all', label: 'All' },
                    { value: 'UPI', label: 'UPI' },
                    { value: 'Cash', label: 'Cash' },
                    { value: 'Credit Card', label: 'Credit' },
                    { value: 'Debit Card', label: 'Debit' },
                    { value: 'Net Banking', label: 'Bank' }
                  ].map((m) => (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => {
                        setPaymentFilter(m.value);
                        setPage(1);
                      }}
                      className={`py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        paymentFilter === m.value
                          ? 'bg-[#1D72B8] text-white'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setPaymentFilter('all');
                  setPage(1);
                  setShowFilterModal(false);
                }}
                className="flex-1 h-10 rounded-full bg-slate-200/75 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[13px] font-semibold text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                className="flex-1 h-10 rounded-full bg-[#1D72B8] hover:bg-[#165C96] text-white text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Centered Entry Receipt (Transaction Details) Modal */}
      {detailTx && (() => {
        const isCredit = Boolean(detailTx.amount < 0 || detailTx.is_refund);
        return createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
            <div className="fixed inset-0" onClick={() => setDetailTx(null)} />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Entry Receipt"
              className="relative z-10 w-full max-w-sm bg-white dark:bg-[#111B2E] rounded-3xl p-5 shadow-2xl border border-slate-200/80 dark:border-white/10 space-y-4 animate-scale-in max-h-[90dvh] overflow-y-auto"
              style={{ overscrollBehavior: 'contain' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Entry Receipt</span>
                <button
                  type="button"
                  onClick={() => setDetailTx(null)}
                  aria-label="Close Details"
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${detailTx.color || '#1D72B8'}1A` }}
                >
                  <CategoryIcon name={detailTx.category} icon={detailTx.icon} color={detailTx.color || '#1D72B8'} size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-base font-extrabold text-[#0B1220] dark:text-white truncate">
                    {detailTx.description || detailTx.category}
                  </div>
                  <div className="text-xs text-slate-400">{formatDateHeader(detailTx.date)}</div>
                </div>
              </div>

              <div className={`text-3xl font-extrabold tabular-nums tracking-tight ${
                isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#0B1220] dark:text-white'
              }`}>
                {isCredit ? `+${formatCurrency(Math.abs(detailTx.amount))}` : `-${formatCurrency(detailTx.amount)}`}
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-white/5 divide-y divide-slate-200/60 dark:divide-white/5 text-xs">
                <div className="px-3.5 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-400">Category</span>
                  <span className="font-bold text-[#0B1220] dark:text-white text-right">{detailTx.category}</span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-400">Payment Rail</span>
                  <span className="font-bold text-[#0B1220] dark:text-white text-right">{detailTx.payment_mode || 'UPI'}</span>
                </div>
                {detailTx.description && (
                  <div className="px-3.5 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-400 shrink-0">Note</span>
                    <span className="font-bold text-[#0B1220] dark:text-white text-right break-words max-w-[65%]">
                      {detailTx.description}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const id = detailTx.id;
                    setDetailTx(null);
                    setDeleteConfirmId(id);
                  }}
                  className="flex-1 h-10 rounded-full bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const tx = detailTx;
                    setDetailTx(null);
                    onEditTransaction(tx);
                  }}
                  className="flex-1 h-10 rounded-full bg-[#1D72B8] hover:bg-[#165C96] text-white text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                >
                  Edit Entry
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Single Delete Confirmation Modal */}
      {deleteConfirmId && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="fixed inset-0" onClick={() => setDeleteConfirmId(null)} />
          <div
            className="relative z-10 bg-white dark:bg-[#111B2E] rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/10 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 size={18} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">
                  Delete this entry?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This transaction will be permanently removed from your passbook.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 h-10 rounded-full bg-slate-200/75 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[13px] font-semibold text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteConfirmId)}
                disabled={deletingId === deleteConfirmId}
                className="flex-1 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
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
            className="relative z-10 bg-white dark:bg-[#111B2E] rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl border border-slate-200/80 dark:border-white/10 animate-scale-in"
            style={{ overscrollBehavior: 'contain' }}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <Trash2 size={18} />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white">
                  Delete {selectedIds.size} {selectedIds.size > 1 ? 'entries' : 'entry'}?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All {selectedIds.size} selected transactions will be permanently removed.
                </p>
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBulkDeleteConfirm(false)}
                className="flex-1 h-10 rounded-full bg-slate-200/75 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-[13px] font-semibold text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                disabled={bulkDeleting}
                className="flex-1 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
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

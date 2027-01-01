import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Tag, Plus, Trash2, Edit2, Archive, RotateCcw, X, ArrowLeft, Check,
  AlertCircle, AlertTriangle, ArrowRight, RefreshCw, Search,
  Utensils, ShoppingBasket, Car, Home, Lightbulb, ShoppingBag,
  HeartPulse, Film, BookOpen, Plane, CreditCard, Gift, Repeat,
  MoreHorizontal, PawPrint, ShieldCheck, TrendingUp, Wrench,
  Receipt, Users, Briefcase, Coffee, Smartphone, Shield, Zap
} from 'lucide-react';
import CategoryIcon from './CategoryIcon';
import CustomDropdown from './CustomDropdown';
import * as api from '../services/api';
import { compareTransactionsNewestFirst } from '../utils/txSort';
import { getCurrentCycleMonthKey, isDateInCycle, loadCycleStartDay } from '../utils/budgetCycle';
import { SUGGESTED_OPTIONAL_CATEGORIES } from '../services/firestoreService';

export default function CategoryManagerModal({
  isOpen,
  onClose,
  categories = [],
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onArchiveCategory,
  onRestoreCategory,
  onReassignCategory,
  onViewCategoryTransactions,
  initialTab = 'active',
  initialAdd = false
}) {
  const [activeTab, setActiveTab] = useState(initialTab || 'active'); // 'active' | 'archived'
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  // Editing Category state
  const [editingCategory, setEditingCategory] = useState(null);
  const [editName, setEditName] = useState('');
  const [editIcon, setEditIcon] = useState('Tag');
  const [editColor, setEditColor] = useState('#1D72B8');
  const [editIsQuick, setEditIsQuick] = useState(false);
  const [editError, setEditError] = useState('');

  // New Category state
  const [newName, setNewName] = useState('');
  const [newIcon, setNewIcon] = useState('Tag');
  const [newColor, setNewColor] = useState('#1D72B8');
  const [newIsQuick, setNewIsQuick] = useState(false);
  const [newError, setNewError] = useState('');
  const [isAdding, setIsAdding] = useState(Boolean(initialAdd));
  const [previewCategory, setPreviewCategory] = useState(null);
  const [previewScope, setPreviewScope] = useState('month'); // 'month' | 'all'

  useEffect(() => {
    if (isOpen) {
      if (initialTab) setActiveTab(initialTab);
      if (initialAdd !== undefined) setIsAdding(Boolean(initialAdd));
      setSearchQuery('');
      setShowSearch(false);
      setPreviewCategory(null);
    }
  }, [isOpen, initialTab, initialAdd]);

  const previewTransactions = useMemo(() => {
    if (!isOpen || !previewCategory) return [];
    const target = String(previewCategory.name || '').toLowerCase();
    const cycleStartDay = loadCycleStartDay();
    const curMonth = getCurrentCycleMonthKey(cycleStartDay);
    const all = api.getLocalTransactions().filter(
      (tx) => String(tx.category || '').toLowerCase() === target
    );
    const filtered = previewScope === 'month'
      ? all.filter((tx) => isDateInCycle(tx.date, curMonth, cycleStartDay, tx.month_key))
      : all;
    return filtered.sort(compareTransactionsNewestFirst);
  }, [isOpen, previewCategory, previewScope]);

  const previewTotal = useMemo(
    () => previewTransactions.reduce((sum, tx) => sum + Math.abs(parseFloat(tx.amount) || 0), 0),
    [previewTransactions]
  );

  // Removing Category / Smart Confirmation state
  const [removingCategory, setRemovingCategory] = useState(null);
  const [checkingTxCount, setCheckingTxCount] = useState(false);
  const [txCount, setTxCount] = useState(0);
  const [reassignTarget, setReassignTarget] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (editingCategory) setEditingCategory(null);
        else if (removingCategory) setRemovingCategory(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, editingCategory, removingCategory, onClose]);

  // Supported Icon Palette
  const iconList = [
    { name: 'Utensils', label: 'Food' },
    { name: 'ShoppingBasket', label: 'Groceries' },
    { name: 'Car', label: 'Transport' },
    { name: 'Home', label: 'Housing' },
    { name: 'Lightbulb', label: 'Utilities' },
    { name: 'ShoppingBag', label: 'Shopping' },
    { name: 'HeartPulse', label: 'Medical' },
    { name: 'Sparkles', label: 'Personal' },
    { name: 'Film', label: 'Entertainment' },
    { name: 'BookOpen', label: 'Education' },
    { name: 'Plane', label: 'Travel' },
    { name: 'CreditCard', label: 'EMI' },
    { name: 'Gift', label: 'Gifts' },
    { name: 'Repeat', label: 'Subscriptions' },
    { name: 'MoreHorizontal', label: 'Other' },
    { name: 'PawPrint', label: 'Pet Care' },
    { name: 'ShieldCheck', label: 'Insurance' },
    { name: 'TrendingUp', label: 'Investments' },
    { name: 'Wrench', label: 'Maintenance' },
    { name: 'Receipt', label: 'Fees' },
    { name: 'Users', label: 'Family' },
    { name: 'Briefcase', label: 'Business' },
    { name: 'Coffee', label: 'Cafe' },
    { name: 'Smartphone', label: 'Recharge' }
  ];

  const colorOptions = [
    '#1D72B8', '#10B981', '#F59E0B', '#EC4899', '#3B82F6', '#6366F1',
    '#EF4444', '#3B82F6', '#0EA5E9', '#F97316', '#F43F5E', '#64748B'
  ];

  // Active vs Archived Categories
  const activeCategories = useMemo(() => {
    return categories.filter(c => !c.archived);
  }, [categories]);

  const archivedCategories = useMemo(() => {
    return categories.filter(c => Boolean(c.archived));
  }, [categories]);

  const duplicateGroups = useMemo(() => {
    return api.findDuplicateCategoryGroups(categories);
  }, [categories]);

  const duplicateExtraCount = useMemo(() => {
    return duplicateGroups.reduce((sum, list) => sum + (list.length - 1), 0);
  }, [duplicateGroups]);

  const [mergingDuplicates, setMergingDuplicates] = useState(false);

  const handleMergeDuplicates = async () => {
    try {
      setMergingDuplicates(true);
      await api.deduplicateCategories();
      if (onRestoreCategory) {
        // Trigger parent category reload cleanly if no dedicated reload prop
      }
      window.location.reload();
    } catch (err) {
      console.error('Duplicate category merge error:', err);
    } finally {
      setMergingDuplicates(false);
    }
  };

  // Standard vs Custom Active
  const standardCategories = useMemo(() => {
    return activeCategories.filter(c => Boolean(c.is_system));
  }, [activeCategories]);

  const customCategories = useMemo(() => {
    return activeCategories.filter(c => !c.is_system);
  }, [activeCategories]);

  // Suggested Optional Categories that are not yet added
  const unaddedSuggestions = useMemo(() => {
    const existingNames = new Set(categories.map(c => (c.name || '').toLowerCase().trim()));
    return (SUGGESTED_OPTIONAL_CATEGORIES || []).filter(
      s => !existingNames.has((s.name || '').toLowerCase().trim())
    );
  }, [categories]);

  // Search filter
  const filterList = (list) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase().trim();
    return list.filter(c => (c.name || '').toLowerCase().includes(q));
  };

  // Start Editing
  const handleOpenEdit = (cat) => {
    setEditingCategory(cat);
    setEditName(cat.name || '');
    setEditIcon(cat.icon || 'Tag');
    setEditColor(cat.color || '#1D72B8');
    setEditIsQuick(Boolean(cat.is_quick));
    setEditError('');
  };

  // Save Edit
  const handleSaveEdit = async (e) => {
    if (e) e.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError('Category name cannot be empty');
      return;
    }

    // Check duplicate name
    const isDuplicate = activeCategories.some(
      c => c.id !== editingCategory.id && (c.name || '').toLowerCase().trim() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setEditError(`A category named "${trimmed}" already exists`);
      return;
    }

    try {
      setActionLoading(true);
      if (onUpdateCategory) {
        await onUpdateCategory(editingCategory.id, {
          name: trimmed,
          icon: editIcon,
          color: editColor,
          is_quick: editIsQuick
        });
      }
      setEditingCategory(null);
    } catch (err) {
      setEditError(err.message || 'Failed to update category');
    } finally {
      setActionLoading(false);
    }
  };

  // Start Adding
  const handleCreateNew = async (e) => {
    if (e) e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setNewError('Category name cannot be empty');
      return;
    }

    const isDuplicate = activeCategories.some(
      c => (c.name || '').toLowerCase().trim() === trimmed.toLowerCase()
    );
    if (isDuplicate) {
      setNewError(`A category named "${trimmed}" already exists`);
      return;
    }

    try {
      setActionLoading(true);
      if (onAddCategory) {
        await onAddCategory({
          name: trimmed,
          icon: newIcon,
          color: newColor,
          is_quick: newIsQuick,
          is_system: false
        });
      }
      setNewName('');
      setNewError('');
      setIsAdding(false);
    } catch (err) {
      setNewError(err.message || 'Failed to create category');
    } finally {
      setActionLoading(false);
    }
  };

  // Add 1-click suggested optional category
  const handleAddSuggestion = async (sug) => {
    try {
      setActionLoading(true);
      if (onAddCategory) {
        await onAddCategory({
          name: sug.name,
          icon: sug.icon,
          color: sug.color,
          is_quick: false,
          is_system: false
        });
      }
    } catch (err) {
      console.warn('Failed to add suggested category:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Start Removal check
  const handleOpenRemove = async (cat) => {
    setRemovingCategory(cat);
    setCheckingTxCount(true);
    setTxCount(0);
    // Find a default reassign target other than this category
    const otherCat = activeCategories.find(c => c.id !== cat.id);
    setReassignTarget(otherCat ? otherCat.name : 'Other');

    try {
      const count = await api.countCategoryTransactions(cat.name);
      setTxCount(count);
    } catch (err) {
      console.warn('Could not count category transactions:', err);
    } finally {
      setCheckingTxCount(false);
    }
  };

  // Safe Direct Delete (when count === 0)
  const handleConfirmDirectDelete = async () => {
    if (!removingCategory) return;
    try {
      setActionLoading(true);
      if (onDeleteCategory) {
        await onDeleteCategory(removingCategory.id);
      }
      setRemovingCategory(null);
    } catch (err) {
      console.error('Delete category error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Reassign & Remove
  const handleConfirmReassign = async () => {
    if (!removingCategory || !reassignTarget) return;
    try {
      setActionLoading(true);
      if (onReassignCategory) {
        await onReassignCategory(removingCategory.name, reassignTarget, removingCategory.id);
      } else if (onDeleteCategory) {
        await onDeleteCategory(removingCategory.id);
      }
      setRemovingCategory(null);
    } catch (err) {
      console.error('Reassign category error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Archive Category (when count > 0 or user preference)
  const handleConfirmArchive = async () => {
    if (!removingCategory) return;
    try {
      setActionLoading(true);
      if (onArchiveCategory) {
        await onArchiveCategory(removingCategory.id);
      }
      setRemovingCategory(null);
    } catch (err) {
      console.error('Archive category error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  // Restore Category
  const handleRestore = async (cat) => {
    try {
      setActionLoading(true);
      if (onRestoreCategory) {
        await onRestoreCategory(cat.id);
      }
    } catch (err) {
      console.error('Restore category error:', err);
    } finally {
      setActionLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10040] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in select-none" style={{ touchAction: 'none' }}>
      <div className="fixed inset-0" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Manage Categories"
        className="relative w-full max-w-lg bg-[#F4F7FB] dark:bg-[#070B14] sm:soft-blue-atmosphere rounded-3xl border border-white/60 dark:border-white/10 shadow-2xl z-10 max-h-[85dvh] flex flex-col overflow-hidden animate-scale-in"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Standard Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-white/95 dark:bg-[#0B1220]/95 sm:bg-transparent border-b border-slate-200/60 dark:border-white/10 sm:border-b-0 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close categories"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 sm:bg-white/90 sm:hover:bg-white dark:bg-white/10 dark:hover:bg-white/20 flex items-center justify-center text-[#0B1220] dark:text-white shadow-xs transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} />
          </button>

          <h2 className="text-sm font-bold text-[#0B1220] dark:text-white tracking-tight truncate px-2">
            Categories
          </h2>

          {!isAdding && activeTab === 'active' ? (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="h-9 px-3.5 rounded-full bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
            >
              <Plus size={14} strokeWidth={2.5} />
              <span>Add</span>
            </button>
          ) : (
            <div className="w-9" />
          )}
        </div>

        {/* Clean Segmented Tabs + Compact Search Icon (hidden during in-place preview) */}
        {!previewCategory && (
        <div className="px-4 pb-2.5 space-y-2 flex-shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 grid grid-cols-2 gap-1 p-1 rounded-full bg-white/85 dark:bg-[#111B2E] border border-white/80 dark:border-white/10 shadow-xs">
              <button
                type="button"
                onClick={() => setActiveTab('active')}
                className={`py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  activeTab === 'active'
                    ? 'bg-[#1D72B8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1220] dark:hover:text-white'
                }`}
              >
                Active ({activeCategories.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('archived')}
                className={`py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  activeTab === 'archived'
                    ? 'bg-[#1D72B8] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0B1220] dark:hover:text-white'
                }`}
              >
                <Archive size={12} />
                <span>Archived ({archivedCategories.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowSearch((s) => {
                  if (s) setSearchQuery('');
                  return !s;
                });
              }}
              aria-label="Search categories"
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer flex-shrink-0 ${
                showSearch
                  ? 'bg-[#1D72B8] border-[#1D72B8] text-white'
                  : 'bg-white/85 dark:bg-[#111B2E] border-white/80 dark:border-white/10 text-slate-600 dark:text-slate-300 shadow-xs'
              }`}
            >
              <Search size={14} />
            </button>
          </div>

          {showSearch && (
            <div className="relative animate-fade-in">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                autoFocus
                placeholder="Search categories..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-8 pr-8 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111B2E] text-xs font-medium text-[#0B1220] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1D72B8]/35"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}
        </div>
        )}

        {/* Scrollable Category Content Area */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
          {/* Duplicate Categories Auto-Merge Banner */}
          {duplicateExtraCount > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 flex-shrink-0" />
                <span className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">
                  {duplicateExtraCount} duplicate {duplicateExtraCount === 1 ? 'category' : 'categories'} found
                </span>
              </div>
              <button
                type="button"
                data-testid="merge-duplicate-categories-btn"
                disabled={mergingDuplicates}
                onClick={handleMergeDuplicates}
                className="px-3 py-1.5 rounded-full bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-[11px] font-bold flex-shrink-0 cursor-pointer transition-colors"
              >
                {mergingDuplicates ? 'Merging...' : 'Merge Duplicates'}
              </button>
            </div>
          )}

          {/* Inline Add Custom Category Form */}
          {isAdding && (
            <form onSubmit={handleCreateNew} className="p-4 rounded-2xl bg-white dark:bg-[#111B2E] border border-[#1D72B8]/40 shadow-xs space-y-3 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0B1220] dark:text-white">
                  New Custom Category
                </span>
                <button
                  type="button"
                  onClick={() => { setIsAdding(false); setNewError(''); }}
                  className="text-xs font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              {newError && (
                <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                  <AlertCircle size={13} />
                  <span>{newError}</span>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. Gym, Pet Care, Coffee..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="flex-1 h-9 px-3 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B1220] text-[#0B1220] dark:text-white focus:outline-none focus:border-[#1D72B8]"
                />
                <button
                  type="submit"
                  disabled={actionLoading || !newName.trim()}
                  className="px-4 h-9 bg-[#1D72B8] hover:bg-[#165C96] disabled:opacity-50 text-white rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  {actionLoading && <RefreshCw size={12} className="animate-spin" />}
                  <span>Save</span>
                </button>
              </div>

              <div>
                <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 bg-slate-50 dark:bg-[#0B1220] rounded-xl border border-slate-200/60 dark:border-white/5">
                  {iconList.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setNewIcon(item.name)}
                      title={item.label}
                      className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                        newIcon === item.name
                          ? 'bg-[#1D72B8] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
                      }`}
                    >
                      <CategoryIcon icon={item.name} size={14} color={newIcon === item.name ? '#FFFFFF' : newColor} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {colorOptions.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewColor(hex)}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${newColor === hex ? 'scale-125 ring-2 ring-[#1D72B8] ring-offset-1' : 'opacity-75 hover:opacity-100'}`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </form>
          )}

          {/* TAB 1: ACTIVE CATEGORIES */}
          {activeTab === 'active' && (
            <div className="space-y-4">

              {/* Slim Horizontal Suggested Pills */}
              {unaddedSuggestions.length > 0 && !searchQuery && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 block">
                    Quick Add Suggestions
                  </span>
                  <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                    {unaddedSuggestions.map((sug) => (
                      <button
                        key={sug.name}
                        type="button"
                        onClick={() => handleAddSuggestion(sug)}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-slate-200 hover:border-[#1D72B8] transition-all shadow-xs flex-shrink-0 cursor-pointer"
                      >
                        <CategoryIcon icon={sug.icon} size={12} color={sug.color} />
                        <span>{sug.name}</span>
                        <Plus size={11} className="text-[#1D72B8]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Categories Card */}
              {filterList(customCategories).length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 block">
                    Custom ({filterList(customCategories).length})
                  </span>
                  <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                    {filterList(customCategories).map((cat) => {
                      const isExpanded = previewCategory?.name === cat.name;
                      return (
                        <div key={cat.id || cat.name} className="transition-colors">
                          <div className="px-3.5 py-2.5 min-h-[52px] flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                            <button
                              type="button"
                              onClick={() => setPreviewCategory(isExpanded ? null : cat)}
                              className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                              title={`Preview ${cat.name} transactions`}
                            >
                              <div
                                className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                                style={{ backgroundColor: `${cat.color || '#1D72B8'}15` }}
                              >
                                <CategoryIcon icon={cat.icon || 'Tag'} size={15} color={cat.color || '#1D72B8'} />
                              </div>
                              <span className="text-xs font-semibold text-[#0B1220] dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#60A5FA] truncate">
                                {cat.name}
                              </span>
                            </button>

                            <div className="flex items-center gap-1 flex-shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(cat)}
                                className="p-2 rounded-lg text-slate-400 hover:text-[#1D72B8] hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                title="Edit Category"
                              >
                                <Edit2 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenRemove(cat)}
                                className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                                title="Remove Category"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 dark:border-white/5 bg-[#F4F7FB]/70 dark:bg-white/[0.02] space-y-2.5 animate-fade-in" data-testid="category-inline-preview">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-200/70 dark:bg-white/10">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewScope('month')}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                      previewScope === 'month' ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-300'
                                    }`}
                                  >
                                    This Month
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPreviewScope('all')}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                      previewScope === 'all' ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-300'
                                    }`}
                                  >
                                    All Time
                                  </button>
                                </div>
                                <div className="text-right">
                                  <div className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                                    ₹{Math.round(previewTotal).toLocaleString('en-IN')}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {previewTransactions.length} {previewTransactions.length === 1 ? 'entry' : 'entries'}
                                  </div>
                                </div>
                              </div>

                              {previewTransactions.length === 0 ? (
                                <p className="text-[11px] text-slate-400 text-center py-2">
                                  No entries in {cat.name} ({previewScope === 'month' ? 'this month' : 'all time'}).
                                </p>
                              ) : (
                                <div className="rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 max-h-52 overflow-y-auto">
                                  {previewTransactions.map((tx) => (
                                    <div key={tx.id} className="px-3 py-2 flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">
                                          {tx.description || cat.name}
                                        </div>
                                        <div className="text-[11px] text-slate-400 truncate">
                                          {tx.date} · {tx.payment_mode || 'UPI'}
                                        </div>
                                      </div>
                                      <div className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums shrink-0">
                                        {tx.type === 'income' || tx.is_refund ? '+' : ''}₹{Math.abs(parseFloat(tx.amount) || 0).toLocaleString('en-IN')}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Standard Categories Card */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-1 block">
                  Standard ({filterList(standardCategories).length})
                </span>
                <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                  {filterList(standardCategories).map((cat) => {
                    const isExpanded = previewCategory?.name === cat.name;
                    return (
                      <div key={cat.id || cat.name} className="transition-colors">
                        <div className="px-3.5 py-2.5 min-h-[52px] flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                          <button
                            type="button"
                            onClick={() => setPreviewCategory(isExpanded ? null : cat)}
                            className="flex-1 flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                            title={`Preview ${cat.name} transactions`}
                          >
                            <div
                              className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                              style={{ backgroundColor: `${cat.color || '#1D72B8'}15` }}
                            >
                              <CategoryIcon icon={cat.icon || 'Tag'} size={15} color={cat.color || '#1D72B8'} />
                            </div>
                            <span className="text-xs font-semibold text-[#0B1220] dark:text-white group-hover:text-[#1D72B8] dark:group-hover:text-[#60A5FA] truncate">
                              {cat.name}
                            </span>
                          </button>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(cat)}
                              className="p-2 rounded-lg text-slate-400 hover:text-[#1D72B8] hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                              title="Edit Category"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenRemove(cat)}
                              className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                              title="Remove Category"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 dark:border-white/5 bg-[#F4F7FB]/70 dark:bg-white/[0.02] space-y-2.5 animate-fade-in" data-testid="category-inline-preview">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-200/70 dark:bg-white/10">
                                <button
                                  type="button"
                                  onClick={() => setPreviewScope('month')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                    previewScope === 'month' ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-300'
                                  }`}
                                >
                                  This Month
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPreviewScope('all')}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                    previewScope === 'all' ? 'bg-white dark:bg-[#1D72B8] text-[#0B1220] dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-300'
                                  }`}
                                >
                                  All Time
                                </button>
                              </div>
                              <div className="text-right">
                                <div className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums">
                                  ₹{Math.round(previewTotal).toLocaleString('en-IN')}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {previewTransactions.length} {previewTransactions.length === 1 ? 'entry' : 'entries'}
                                </div>
                              </div>
                            </div>

                            {previewTransactions.length === 0 ? (
                              <p className="text-[11px] text-slate-400 text-center py-2">
                                No entries in {cat.name} ({previewScope === 'month' ? 'this month' : 'all time'}).
                              </p>
                            ) : (
                              <div className="rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 max-h-52 overflow-y-auto">
                                {previewTransactions.map((tx) => (
                                  <div key={tx.id} className="px-3 py-2 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">
                                        {tx.description || cat.name}
                                      </div>
                                      <div className="text-[11px] text-slate-400 truncate">
                                        {tx.date} · {tx.payment_mode || 'UPI'}
                                      </div>
                                    </div>
                                    <div className="text-xs font-extrabold text-[#0B1220] dark:text-white tabular-nums shrink-0">
                                      {tx.type === 'income' || tx.is_refund ? '+' : ''}₹{Math.abs(parseFloat(tx.amount) || 0).toLocaleString('en-IN')}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ARCHIVED CATEGORIES */}
          {activeTab === 'archived' && (
            <div className="space-y-3">
              <div className="p-3 rounded-2xl bg-white/80 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300">
                Archived categories are hidden from new expenses, while past transactions and reports stay intact.
              </div>

              {archivedCategories.length === 0 ? (
                <div className="p-8 rounded-2xl bg-white/70 dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 text-center text-xs text-slate-400">
                  No archived categories.
                </div>
              ) : (
                <div className="rounded-2xl bg-white dark:bg-[#111B2E] border border-slate-200/80 dark:border-white/10 shadow-xs divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                  {filterList(archivedCategories).map((cat) => (
                    <div
                      key={cat.id || cat.name}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                          style={{ backgroundColor: `${cat.color || '#64748B'}15` }}
                        >
                          <CategoryIcon icon={cat.icon || 'Tag'} size={15} color={cat.color || '#64748B'} />
                        </div>
                        <span className="text-xs font-semibold text-[#0B1220] dark:text-white truncate">
                          {cat.name}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRestore(cat)}
                        disabled={actionLoading}
                        className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-white/10 hover:border-[#1D72B8] text-xs font-semibold text-[#1D72B8] dark:text-[#60A5FA] transition-all flex items-center gap-1 cursor-pointer flex-shrink-0"
                      >
                        <RotateCcw size={12} />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          SUB-DIALOG 1: EDIT CATEGORY MODAL
         ======================================================== */}
      {editingCategory && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="fixed inset-0" onClick={() => setEditingCategory(null)} />
          <div className="relative w-full max-w-md bg-white dark:bg-[#111B2E] rounded-3xl p-6 border border-slate-200 dark:border-white/10 shadow-2xl z-10 space-y-4 animate-scale-in max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs"
                  style={{ backgroundColor: editColor }}
                >
                  <CategoryIcon icon={editIcon} size={15} />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Edit Category: {editingCategory.name}
                </h3>
              </div>
              <button onClick={() => setEditingCategory(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-white">
                <X size={16} />
              </button>
            </div>

            {editError && (
              <div className="text-xs text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1">
                <AlertCircle size={13} />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:border-[#1D72B8]"
                />
              </div>

              {/* Icon Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Category Icon
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-slate-50 dark:bg-white/5 rounded-xl border border-slate-200/60 dark:border-white/5">
                  {iconList.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => setEditIcon(item.name)}
                      className={`p-2 rounded-lg transition-all cursor-pointer ${editIcon === item.name
                        ? 'bg-[#1D72B8] text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                    >
                      <CategoryIcon icon={item.name} size={15} color={editIcon === item.name ? '#FFFFFF' : editColor} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Color Swatches */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Accent Color
                </label>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {colorOptions.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setEditColor(hex)}
                      className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${editColor === hex ? 'scale-125 ring-2 ring-white dark:ring-blue-400 shadow-md' : 'opacity-70 hover:opacity-100'}`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading || !editName.trim()}
                  className="px-5 py-2 rounded-xl bg-[#1D72B8] hover:bg-[#19629E] text-white text-xs font-bold transition-all shadow-md shadow-blue-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                  <span>Save Changes</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          SUB-DIALOG 2: SMART REMOVAL & REASSIGN CONFIRMATION
         ======================================================== */}
      {removingCategory && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="fixed inset-0" onClick={() => setRemovingCategory(null)} />
          <div className="relative w-full max-w-md bg-white dark:bg-[#111B2E] rounded-3xl p-6 border border-slate-200 dark:border-white/10 shadow-2xl z-10 space-y-4 animate-scale-in max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Remove Category: {removingCategory.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Historical transaction protection guard
                </p>
              </div>
            </div>

            {checkingTxCount ? (
              <div className="py-6 text-center space-y-2">
                <RefreshCw size={20} className="animate-spin text-[#1D72B8] mx-auto" />
                <p className="text-xs text-slate-500">Checking historical transactions...</p>
              </div>
            ) : txCount === 0 ? (
              /* Case 1: 0 Transactions -> Safe Direct Removal */
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300">
                  No existing transactions found under &ldquo;{removingCategory.name}&rdquo;. You can safely remove it from your categories list.
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRemovingCategory(null)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDirectDelete}
                    disabled={actionLoading}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-md shadow-rose-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading && <RefreshCw size={13} className="animate-spin" />}
                    <span>Remove Category</span>
                  </button>
                </div>
              </div>
            ) : (
              /* Case 2: Has Existing Transactions -> Reassign or Archive Choices */
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  <div className="font-bold">
                    &ldquo;{removingCategory.name}&rdquo; has {txCount} recorded transactions.
                  </div>
                  <div>
                    To protect your financial accuracy, historical records will not be deleted. Please choose how to proceed:
                  </div>
                </div>

                {/* Choice A: Reassign Transactions */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ArrowRight size={14} className="text-[#1D72B8]" />
                    <span>Option 1: Reassign {txCount} Transactions</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <CustomDropdown
                        value={reassignTarget}
                        onChange={(val) => setReassignTarget(val)}
                        options={activeCategories
                          .filter(c => c.id !== removingCategory.id)
                          .map(c => ({
                            value: c.name,
                            label: `Reassign to: ${c.name}`,
                            color: c.color
                          }))}
                        placeholder="Choose category..."
                        ariaLabel="Reassign target category"
                        searchable={true}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleConfirmReassign}
                      disabled={actionLoading || !reassignTarget}
                      className="px-3.5 py-2.5 rounded-xl bg-[#1D72B8] hover:bg-[#19629E] text-white text-xs font-bold transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50 flex-shrink-0"
                    >
                      {actionLoading && <RefreshCw size={12} className="animate-spin" />}
                      <span>Reassign &amp; Delete</span>
                    </button>
                  </div>
                </div>

                {/* Choice B: Archive Category */}
                <div className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] space-y-2">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Archive size={14} className="text-blue-500" />
                    <span>Option 2: Archive Category (Recommended)</span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Hides &ldquo;{removingCategory.name}&rdquo; from expense creation dropdowns, while keeping all past reports and transactions 100% intact.
                  </p>

                  <button
                    type="button"
                    onClick={handleConfirmArchive}
                    disabled={actionLoading}
                    className="w-full py-2 rounded-xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold transition-all shadow-md shadow-blue-900/20 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {actionLoading && <RefreshCw size={12} className="animate-spin" />}
                    <span>Archive Category</span>
                  </button>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setRemovingCategory(null)}
                    className="px-4 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

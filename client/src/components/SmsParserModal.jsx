import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  MessageSquare,
  Sparkles,
  Check,
  X,
  Clipboard,
  ShieldCheck,
  BellRing,
  RefreshCw,
  CheckSquare,
  Square,
  Settings2
} from 'lucide-react';
import { parseSmsNotification } from '../services/smsParserService';
import {
  splitPastedSmsBatch,
  parseSmsBatch,
  markSmsBatchImported
} from '../services/smsInboxScannerService';
import {
  isAutoCaptureSupported,
  isNotificationAccessEnabled,
  openNotificationAccessSettings,
  getAutoCaptureMode,
  setAutoCaptureMode,
  fetchParsedPendingCaptures,
  clearNativeCaptures
} from '../services/autoCaptureService';
import { useToast } from '../context/ToastContext';
import CustomDropdown from './CustomDropdown';
import useKeyboardHeight from '../hooks/useKeyboardHeight';

const DEFAULT_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transportation',
  'Shopping',
  'Entertainment',
  'Bills & Utilities',
  'Health & Medical',
  'Miscellaneous'
];

const SAMPLE_BATCH_SMS = `Alert: Rs.450.00 debited from HDFC Bank A/c **1234 on 26-DEC-26 to ZOMATO. Avl bal: Rs.14,250.00
Rs.185.00 spent on ICICI Credit Card XX8812 at BLINKIT on 26-DEC-26.
Paid Rs.60.00 to Metro Station via Google Pay UPI Ref 631298451234`;

export default function SmsParserModal({
  isOpen,
  onClose,
  onSaveExpense,
  formatCurrency = (v) => `₹${Number(v || 0).toLocaleString('en-IN')}`,
  categories = [],
  existingTransactions = []
}) {
  const { showToast } = useToast();
  const keyboardHeight = useKeyboardHeight(isOpen);
  const nativeSupported = isAutoCaptureSupported();

  const [activeTab, setActiveTab] = useState('scan'); // 'scan' | 'single'

  // Auto-Capture & Batch state
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [captureMode, setCaptureMode] = useState(() => getAutoCaptureMode());
  const [batchPasteText, setBatchPasteText] = useState('');
  const [scanItems, setScanItems] = useState([]);
  const [pendingRawIds, setPendingRawIds] = useState([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const batchSubmittingRef = useRef(false);

  // Single SMS state
  const [inputText, setInputText] = useState('');
  const [parsedData, setParsedData] = useState(null);
  const [isSavingSingle, setIsSavingSingle] = useState(false);
  const singleSubmittingRef = useRef(false);

  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [category, setCategory] = useState('Food & Dining');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  const categoryOptions = useMemo(() => {
    if (categories.length > 0) {
      return categories.map((c) => ({ value: c.name, label: c.name, color: c.color }));
    }
    return DEFAULT_CATEGORIES;
  }, [categories]);

  const selectedCount = useMemo(() => scanItems.filter((i) => i.selected).length, [scanItems]);
  const newCount = useMemo(() => scanItems.filter((i) => !i.alreadyAdded).length, [scanItems]);
  const alreadyAddedCount = useMemo(() => scanItems.filter((i) => i.alreadyAdded).length, [scanItems]);

  const refreshNotificationStatusAndQueue = async () => {
    if (!nativeSupported) return;
    setIsChecking(true);
    try {
      const enabled = await isNotificationAccessEnabled();
      setNotifEnabled(enabled);
      setCaptureMode(getAutoCaptureMode());
      if (enabled) {
        const { items, rawIds } = await fetchParsedPendingCaptures(existingTransactions);
        setScanItems(items);
        setPendingRawIds(rawIds || []);
        setHasScanned(true);
      }
    } finally {
      setIsChecking(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    refreshNotificationStatusAndQueue();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !nativeSupported) return undefined;
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        refreshNotificationStatusAndQueue();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    return () => document.removeEventListener('visibilitychange', onResume);
  }, [isOpen, nativeSupported]);

  // Wipe ephemeral SMS state on logout
  useEffect(() => {
    const onLogout = () => {
      setBatchPasteText('');
      setScanItems([]);
      setPendingRawIds([]);
      setHasScanned(false);
      setInputText('');
      setParsedData(null);
    };
    window.addEventListener('expense_tracker_logout', onLogout);
    return () => window.removeEventListener('expense_tracker_logout', onLogout);
  }, []);

  if (!isOpen) return null;

  const handleFieldFocusCapture = (e) => {
    const target = e.target;
    if (!target || typeof target.scrollIntoView !== 'function') return;
    setTimeout(() => {
      try {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {}
    }, 120);
  };

  const handleModeChange = (nextMode) => {
    setCaptureMode(nextMode);
    setAutoCaptureMode(nextMode);
    showToast(
      nextMode === 'auto_log'
        ? 'Expenses will auto-log when PocketNook opens'
        : 'Expenses will wait for your review before saving',
      'info'
    );
  };

  const handleScanBatchText = (textOverride) => {
    const text = typeof textOverride === 'string' ? textOverride : batchPasteText;
    const msgs = splitPastedSmsBatch(text);
    const parsed = parseSmsBatch(msgs, existingTransactions);
    setScanItems(parsed);
    setPendingRawIds([]);
    setHasScanned(true);
    if (parsed.length === 0) {
      showToast('No valid bank or UPI transactions found in pasted text.', 'info');
    } else {
      const fresh = parsed.filter((i) => !i.alreadyAdded).length;
      showToast(`Detected ${fresh} new transaction${fresh === 1 ? '' : 's'}!`, 'success');
    }
  };

  const toggleItemSelected = (fingerprint) => {
    setScanItems((prev) =>
      prev.map((item) =>
        item.fingerprint === fingerprint ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const updateScanItemField = (fingerprint, field, val) => {
    setScanItems((prev) =>
      prev.map((item) => (item.fingerprint === fingerprint ? { ...item, [field]: val } : item))
    );
  };

  const handleToggleSelectAllNew = () => {
    const allNewSelected = scanItems.filter((i) => !i.alreadyAdded).every((i) => i.selected);
    setScanItems((prev) =>
      prev.map((item) =>
        item.alreadyAdded ? item : { ...item, selected: !allNewSelected }
      )
    );
  };

  const handleAddSelectedBatch = async () => {
    if (batchSubmittingRef.current || isSavingBatch) return;
    const toAdd = scanItems.filter((i) => i.selected && Number(i.amount) > 0);
    if (toAdd.length === 0) {
      showToast('Select at least one transaction to add.', 'info');
      return;
    }

    batchSubmittingRef.current = true;
    setIsSavingBatch(true);
    let addedCount = 0;
    const importedPrints = [];

    try {
      for (const item of toAdd) {
        await onSaveExpense({
          amount: Number(item.amount),
          description: (item.description || item.category || 'Auto-Captured Expense').trim(),
          category: item.category || 'Miscellaneous',
          payment_mode: item.payment_mode || 'UPI',
          date: item.date || new Date().toISOString().slice(0, 10),
          type: item.type || 'expense',
          is_refund: Boolean(item.is_refund),
          skipCelebration: true,
          notes: 'Auto-added from SMS/UPI Notification'
        });
        addedCount += 1;
        importedPrints.push(item.fingerprint);
      }

      markSmsBatchImported(importedPrints);
      if (pendingRawIds.length > 0) {
        await clearNativeCaptures(pendingRawIds);
      }
      showToast(`Added ${addedCount} expense${addedCount === 1 ? '' : 's'}!`, 'success');
      handleReset();
      onClose();
    } catch (err) {
      if (importedPrints.length > 0) {
        markSmsBatchImported(importedPrints);
      }
      showToast(err?.message || 'Failed while adding captured expenses.', 'error');
    } finally {
      batchSubmittingRef.current = false;
      setIsSavingBatch(false);
    }
  };

  // --- Single SMS Handlers ---
  const handleParseSingle = (text) => {
    const res = parseSmsNotification(text);
    if (res.success) {
      setParsedData(res);
      setAmount(String(res.amount));
      setMerchant(res.merchant);
      setCategory(res.category);
      setPaymentMode(res.paymentMode);
      setDate(res.date);
    } else {
      setParsedData(null);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          if (activeTab === 'scan') {
            setBatchPasteText(text);
            handleScanBatchText(text);
          } else {
            setInputText(text);
            handleParseSingle(text);
          }
          showToast('Pasted from clipboard!', 'success');
          return;
        }
      }
    } catch {}
    showToast('Please paste text manually into the box', 'info');
  };

  const handleSaveSingle = async (e) => {
    if (e) e.preventDefault();
    if (singleSubmittingRef.current || isSavingSingle) return;
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      showToast('Please enter a valid amount', 'error');
      return;
    }
    if (!merchant.trim()) {
      showToast('Please enter a merchant or description', 'error');
      return;
    }

    try {
      singleSubmittingRef.current = true;
      setIsSavingSingle(true);
      await onSaveExpense({
        amount: numAmount,
        description: merchant.trim(),
        category,
        payment_mode: paymentMode,
        date: date || new Date().toISOString().slice(0, 10),
        type: parsedData?.type === 'income' ? 'income' : 'expense',
        is_refund: parsedData?.type === 'refund'
      });
      showToast(`Logged ₹${numAmount} for ${merchant}!`, 'success');
      handleReset();
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to save expense', 'error');
    } finally {
      singleSubmittingRef.current = false;
      setIsSavingSingle(false);
    }
  };

  const handleReset = () => {
    setBatchPasteText('');
    setScanItems([]);
    setPendingRawIds([]);
    setHasScanned(false);
    setInputText('');
    setParsedData(null);
    setAmount('');
    setMerchant('');
    setCategory('Food & Dining');
    setPaymentMode('UPI');
    setDate(new Date().toISOString().slice(0, 10));
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[10040] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-fade-in"
      data-testid="sms-parser-modal"
      style={{
        overscrollBehavior: 'contain',
        paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined
      }}
    >
      <div className="fixed inset-0" onClick={onClose} />
      <div
        onFocusCapture={handleFieldFocusCapture}
        className="relative z-10 w-full max-w-2xl bg-white dark:bg-[#111B2E] rounded-t-3xl sm:rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-full sm:max-h-[90dvh] animate-slide-up"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Drag Handle + Header */}
        <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10 bg-blue-50/40 dark:bg-white/[0.02]">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-2.5 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#1D72B8] text-white flex items-center justify-center shadow-sm shrink-0">
                <BellRing size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                  Auto-Capture &amp; SMS Parser
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  100% On-Device · No READ_SMS · Ignores OTPs
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                handleReset();
                onClose();
              }}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          {/* 2-Tab Switcher */}
          <div className="mt-3 grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-white/5">
            <button
              type="button"
              data-testid="sms-tab-scan"
              onClick={() => setActiveTab('scan')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'scan'
                  ? 'bg-white dark:bg-[#0B1220] text-[#1D72B8] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BellRing size={13} />
              <span>{nativeSupported ? 'Auto-Capture' : 'Batch Scan'}</span>
            </button>
            <button
              type="button"
              data-testid="sms-tab-single"
              onClick={() => setActiveTab('single')}
              className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'single'
                  ? 'bg-white dark:bg-[#0B1220] text-[#1D72B8] dark:text-[#60A5FA] shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <MessageSquare size={13} />
              <span>Single SMS</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {activeTab === 'scan' ? (
            <>
              {nativeSupported && (
                <div className="rounded-2xl p-4 bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          Notification Auto-Capture
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            notifEnabled
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {notifEnabled ? 'Active' : 'Setup Needed'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Captures GPay, PhonePe, Paytm &amp; Bank SMS alerts automatically.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={refreshNotificationStatusAndQueue}
                      disabled={isChecking}
                      aria-label="Refresh auto-capture"
                      className="p-2 rounded-xl bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                    >
                      <RefreshCw size={14} className={isChecking ? 'animate-spin' : ''} />
                    </button>
                  </div>

                  {!notifEnabled ? (
                    <button
                      type="button"
                      onClick={() => openNotificationAccessSettings()}
                      data-testid="enable-autocapture-btn"
                      className="w-full py-3 px-4 rounded-2xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                    >
                      <Settings2 size={15} />
                      <span>Enable Notification Access</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200/70 dark:border-white/10">
                      <button
                        type="button"
                        onClick={() => handleModeChange('auto_log')}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          captureMode === 'auto_log'
                            ? 'bg-[#1D72B8] text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Auto-Log Instantly
                      </button>
                      <button
                        type="button"
                        onClick={() => handleModeChange('review')}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                          captureMode === 'review'
                            ? 'bg-[#1D72B8] text-white'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Review Before Save
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Batch Paste Fallback (Web + Manual Multi-SMS) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {nativeSupported ? 'Or Paste Multiple Bank SMS' : 'Paste Multiple Bank / UPI SMS Alerts'}
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setBatchPasteText(SAMPLE_BATCH_SMS);
                        handleScanBatchText(SAMPLE_BATCH_SMS);
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-[#1D72B8] cursor-pointer"
                    >
                      Try Sample
                    </button>
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Clipboard size={12} />
                      <span>Paste</span>
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={batchPasteText}
                  onChange={(e) => setBatchPasteText(e.target.value)}
                  data-testid="sms-batch-textarea"
                  placeholder="Paste one or more bank/UPI SMS alerts separated by new lines..."
                  className="w-full rounded-2xl p-3 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
                <button
                  type="button"
                  onClick={() => handleScanBatchText()}
                  data-testid="sms-batch-scan-btn"
                  className="w-full py-2.5 px-4 rounded-2xl bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles size={14} />
                  <span>Detect Expenses from Text</span>
                </button>
              </div>

              {/* Detected Transactions Checklist */}
              {hasScanned && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {scanItems.length === 0
                        ? 'No pending bank or UPI alerts'
                        : `${newCount} new · ${alreadyAddedCount} already in ledger`}
                    </span>
                    {newCount > 0 && (
                      <button
                        type="button"
                        onClick={handleToggleSelectAllNew}
                        className="text-[11px] font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        {scanItems.filter((i) => !i.alreadyAdded).every((i) => i.selected)
                          ? 'Deselect New'
                          : 'Select All New'}
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {scanItems.map((item) => (
                      <div
                        key={item.fingerprint}
                        data-testid="sms-scan-item"
                        className={`p-3 rounded-2xl border transition-all ${
                          item.selected
                            ? 'bg-blue-50/40 dark:bg-blue-950/20 border-[#1D72B8]/40'
                            : 'bg-slate-50/70 dark:bg-white/[0.02] border-slate-200/70 dark:border-white/10 opacity-75'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleItemSelected(item.fingerprint)}
                            aria-label="Toggle captured transaction"
                            className="mt-0.5 text-[#1D72B8] dark:text-[#60A5FA] cursor-pointer shrink-0"
                          >
                            {item.selected ? <CheckSquare size={18} /> : <Square size={18} className="text-slate-400" />}
                          </button>

                          <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) => updateScanItemField(item.fingerprint, 'description', e.target.value)}
                                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none border-b border-transparent focus:border-[#1D72B8]"
                              />
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                                  {formatCurrency(item.amount)}
                                </span>
                                {item.type === 'income' && (
                                  <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                    Income
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              <div className="w-36">
                                <CustomDropdown
                                  value={item.category}
                                  onChange={(val) => updateScanItemField(item.fingerprint, 'category', val)}
                                  searchable
                                  ariaLabel="Captured expense category"
                                  className="w-full"
                                  buttonClassName="rounded-xl bg-white dark:bg-[#0B1220] py-1 px-2.5 text-[11px]"
                                  options={categoryOptions}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {item.payment_mode} · {item.date}
                              </span>
                              {item.alreadyAdded && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  Already added
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              {/* Single SMS Paste Input Area */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Paste Bank SMS or UPI Notification Alert
                  </label>
                  <button
                    type="button"
                    onClick={handlePasteClipboard}
                    data-testid="sms-clipboard-paste-btn"
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Clipboard size={12} />
                    <span>Paste Clipboard</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    handleParseSingle(e.target.value);
                  }}
                  data-testid="sms-input-textarea"
                  placeholder="e.g. Alert: Rs.450.00 debited from HDFC Bank A/c **1234 on 24-NOV-26 to ZOMATO. Avl bal: Rs.14,250.00&#10;or simply: Chai 20"
                  className="w-full rounded-2xl p-3 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none transition-all"
                />
              </div>

              {parsedData && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles size={15} className="text-emerald-600 dark:text-emerald-400" />
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
                        Auto-Extracted Details
                      </span>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      {parsedData.confidence}% Confidence
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Amount (₹)
                      </label>
                      <input
                        type="number"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        data-testid="sms-parsed-amount"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-black/30 text-slate-900 dark:text-white font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Merchant / Payee
                      </label>
                      <input
                        type="text"
                        value={merchant}
                        onChange={(e) => setMerchant(e.target.value)}
                        data-testid="sms-parsed-merchant"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-black/30 text-slate-900 dark:text-white font-medium"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Category
                      </label>
                      <CustomDropdown
                        value={category}
                        onChange={setCategory}
                        searchable
                        ariaLabel="SMS expense category"
                        className="w-full"
                        buttonClassName="rounded-xl bg-white dark:bg-black/30 py-1.5"
                        options={categoryOptions}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-1">
                        Payment Mode
                      </label>
                      <CustomDropdown
                        value={paymentMode}
                        onChange={setPaymentMode}
                        ariaLabel="SMS payment mode"
                        className="w-full"
                        buttonClassName="rounded-xl bg-white dark:bg-black/30 py-1.5"
                        options={['UPI', 'Card', 'Net Banking', 'Cash']}
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Privacy Footnote */}
          <div className="flex items-center gap-2 text-[11px] text-slate-400 pt-1">
            <ShieldCheck size={14} className="text-emerald-500 flex-shrink-0" />
            <span>Notifications &amp; SMS never leave your device. Parsed 100% locally with zero tracking.</span>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-3.5 pb-safe border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 bg-white dark:bg-[#0B1220]">
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 cursor-pointer"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            {activeTab === 'scan' ? (
              <button
                type="button"
                onClick={handleAddSelectedBatch}
                disabled={selectedCount === 0 || isSavingBatch}
                data-testid="sms-batch-save-btn"
                className="px-5 py-2.5 rounded-2xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all"
              >
                <Check size={14} />
                <span>
                  {isSavingBatch
                    ? 'Adding...'
                    : `Add ${selectedCount} Expense${selectedCount === 1 ? '' : 's'}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSaveSingle}
                disabled={!parsedData || isSavingSingle}
                data-testid="sms-confirm-save-btn"
                className="px-5 py-2.5 rounded-2xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all"
              >
                <Check size={14} />
                <span>{isSavingSingle ? 'Logging...' : 'Log Expense'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

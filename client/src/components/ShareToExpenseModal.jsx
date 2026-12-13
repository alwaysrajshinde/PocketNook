import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  AlertTriangle,
  Eye,
  EyeOff,
  CopyCheck
} from 'lucide-react';
import { extractSharedExpense } from '../services/shareExtractionService';
import CustomDropdown from './CustomDropdown';
import { detectDuplicateExpense } from '../services/shareDuplicateService';
import { IS_QA } from '../utils/appBrand';
import useKeyboardHeight from '../hooks/useKeyboardHeight';

const PAYMENT_MODES = ['UPI', 'Cash', 'Credit Card', 'Debit Card', 'Net Banking'];

export default function ShareToExpenseModal({
  isOpen,
  sharePayload,
  queueLength = 1,
  categories = [],
  existingTransactions = [],
  currency = '₹',
  onCancel,
  onSave
}) {
  const extraction = useMemo(
    () => extractSharedExpense(sharePayload || {}, categories),
    [sharePayload, categories]
  );

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [referenceId, setReferenceId] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [showOcrDebug, setShowOcrDebug] = useState(false);
  const [saving, setSaving] = useState(false);
  const submittingRef = React.useRef(false);
  const [validationError, setValidationError] = useState('');
  const keyboardHeight = useKeyboardHeight(isOpen);

  const handleFieldFocusCapture = (e) => {
    const target = e.target;
    if (!target || typeof target.scrollIntoView !== 'function') return;
    setTimeout(() => {
      try {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {}
    }, 120);
  };

  useEffect(() => {
    if (!isOpen || !sharePayload) return;
    setAmount(extraction.amount !== null ? String(extraction.amount) : '');
    setDescription(extraction.merchant || '');
    setNote(extraction.note || '');
    setCategory(extraction.category || '');
    setPaymentMode(extraction.paymentMode || 'UPI');
    setDate(extraction.date || new Date().toISOString().slice(0, 10));
    setReferenceId(extraction.referenceId || '');
    setShowPreview(false);
    setShowOcrDebug(false);
    setValidationError('');
  }, [isOpen, sharePayload, extraction]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onCancel]);

  const duplicateCheck = useMemo(
    () =>
      detectDuplicateExpense(
        {
          amount: parseFloat(amount) || 0,
          description,
          date,
          reference_id: referenceId
        },
        existingTransactions
      ),
    [amount, description, date, referenceId, existingTransactions]
  );

  if (!isOpen || !sharePayload) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submittingRef.current || saving) return;
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setValidationError('Please enter a valid expense amount.');
      return;
    }
    if (!category) {
      setValidationError('Please select a category.');
      return;
    }

    submittingRef.current = true;
    setValidationError('');
    setSaving(true);
    try {
      const cleanDesc = (description || '').trim() || category;
      const cleanNote = (note || '').trim();
      const finalDescription = cleanNote && cleanNote.toLowerCase() !== cleanDesc.toLowerCase()
        ? `${cleanDesc} — ${cleanNote}`
        : cleanDesc;

      const notesParts = [];
      if (cleanNote) notesParts.push(cleanNote);
      notesParts.push('Added via Share to Expense');
      if (referenceId.trim()) notesParts.push(`Ref: ${referenceId.trim()}`);

      await onSave({
        amount: numericAmount,
        description: finalDescription,
        category,
        payment_mode: paymentMode,
        date,
        type: 'expense',
        reference_id: referenceId.trim() || undefined,
        notes: notesParts.join(' · ')
      });
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const detected = extraction.detectedFields;

  return createPortal(
    <div
      className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/60 animate-fade-in"
      data-testid="share-to-expense-modal"
      style={{
        overscrollBehavior: 'contain',
        paddingBottom: keyboardHeight > 0 ? `${keyboardHeight}px` : undefined
      }}
    >
      <div className="fixed inset-0" onClick={onCancel} />
      <div className={`relative w-full sm:max-w-md z-10 max-h-full flex flex-col ${keyboardHeight > 0 ? '' : 'mt-8 sm:mt-0'}`}>
        {/* Stacked Background Card Deck when multiple transactions are queued */}
        {queueLength > 2 && (
          <div
            aria-hidden="true"
            data-testid="share-queue-deck-2"
            className="pointer-events-none absolute inset-x-7 -top-5 h-10 rounded-t-3xl bg-white/70 dark:bg-[#162033]/75 border border-slate-200/70 dark:border-white/10 shadow-md"
          />
        )}
        {queueLength > 1 && (
          <div
            aria-hidden="true"
            data-testid="share-queue-deck-1"
            className="pointer-events-none absolute inset-x-3.5 -top-3 h-10 rounded-t-3xl bg-white/90 dark:bg-[#162033] border border-slate-200/90 dark:border-white/15 shadow-lg flex items-start justify-between px-4 pt-1.5"
          >
            <span className="text-[10px] font-bold text-[#1D72B8] dark:text-[#60A5FA] uppercase tracking-wider">
              Up Next
            </span>
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-300">
              {queueLength - 1} more in queue
            </span>
          </div>
        )}

        <form
          key={`${sharePayload?.receivedAt || ''}-${queueLength}`}
          onSubmit={handleSubmit}
          onFocusCapture={handleFieldFocusCapture}
          className="relative w-full max-h-full sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden animate-slide-up"
        >
          {/* Drag Handle + Header */}
          <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10">
            <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-white/15 mx-auto mb-3 sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-base font-extrabold text-[#0B1220] dark:text-white truncate">
                  Review Shared Expense
                </h3>
                {queueLength > 1 && (
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-[#1D72B8] text-white shrink-0">
                    +{queueLength - 1}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel shared expense"
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer shrink-0"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Warnings */}
            {extraction.statusWarning && (
              <div
                className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-700/50 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
                data-testid="share-status-warning"
              >
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div>
                  <div className="font-bold">Please Check Before Saving</div>
                  <p className="text-[11px] opacity-90">{extraction.statusWarning}</p>
                </div>
              </div>
            )}

            {duplicateCheck.isDuplicate && (
              <div
                className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-900/25 border border-rose-200 dark:border-rose-700/50 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200"
                data-testid="share-duplicate-warning"
              >
                <CopyCheck size={15} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div>
                  <div className="font-bold">Possible Duplicate</div>
                  <p className="text-[11px] opacity-90">{duplicateCheck.matchReason}</p>
                </div>
              </div>
            )}

            {validationError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-xs font-semibold text-rose-600 dark:text-rose-300">
                {validationError}
              </div>
            )}

            {/* Open Hero Amount */}
            <div className="text-center space-y-1 py-1">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {detected.amount ? 'Detected amount' : 'Enter amount'}
              </div>
              <div className="flex items-baseline justify-center gap-1">
                <span className="text-2xl font-bold text-slate-400">{currency}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-40 bg-transparent text-center text-4xl font-extrabold text-[#0B1220] dark:text-white tabular-nums focus:outline-none placeholder:text-slate-300 dark:placeholder:text-slate-700"
                />
              </div>
            </div>

            {/* Single Grouped Details Card */}
            <div className="rounded-2xl bg-slate-50/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/5 overflow-visible">
              <div className="px-3.5 py-2.5 flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 w-16 shrink-0">Paid to</span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Merchant or person"
                  className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <div className="px-3.5 py-2.5 flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 w-16 shrink-0">Category</span>
                <div className="flex-1 min-w-0">
                  <CustomDropdown
                    value={category}
                    onChange={setCategory}
                    placeholder="Select category"
                    searchable
                    ariaLabel="Shared expense category"
                    className="w-full"
                    buttonClassName="rounded-xl bg-white dark:bg-[#0B1220] py-2"
                    options={categories.map((cat) => ({ value: cat.name, label: cat.name, color: cat.color }))}
                  />
                </div>
              </div>

              <div className="px-3.5 py-2.5 flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 w-16 shrink-0">Note</span>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note"
                  className="flex-1 min-w-0 bg-transparent text-xs font-medium text-[#0B1220] dark:text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>

              <div className="px-3.5 py-2.5 grid grid-cols-2 gap-2.5">
                <CustomDropdown
                  value={paymentMode}
                  onChange={setPaymentMode}
                  ariaLabel="Shared expense payment mode"
                  className="w-full"
                  buttonClassName="rounded-xl bg-white dark:bg-[#0B1220] py-2 px-2.5"
                  options={PAYMENT_MODES}
                />
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-slate-200 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-white"
                />
              </div>

              <div className="px-3.5 py-2.5 flex items-center gap-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 w-16 shrink-0">Ref / UTR</span>
                <input
                  type="text"
                  value={referenceId}
                  onChange={(e) => setReferenceId(e.target.value)}
                  placeholder="Optional UTR / Ref ID"
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Collapsible Original Shared Content */}
            {(extraction.rawPreview || sharePayload.previewDataUrl) && (
              <div className="rounded-2xl bg-slate-50/90 dark:bg-[#111B2E] border border-slate-200/70 dark:border-white/10 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <span>Original Shared Content</span>
                  {showPreview ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                {showPreview && (
                  <div className="px-3.5 pb-3 space-y-2 border-t border-slate-200/60 dark:border-white/5 pt-2.5">
                    {sharePayload.previewDataUrl && (
                      <img
                        src={sharePayload.previewDataUrl}
                        alt="Shared payment screenshot"
                        className="max-h-40 rounded-xl object-contain mx-auto border border-slate-200/60"
                      />
                    )}
                    {extraction.rawPreview && (
                      <pre className="text-[11px] whitespace-pre-wrap break-words text-slate-600 dark:text-slate-300 font-sans max-h-32 overflow-y-auto">
                        {extraction.rawPreview}
                      </pre>
                    )}
                    {IS_QA && (sharePayload.ocrText || sharePayload.text) && (
                      <div className="pt-1 border-t border-slate-200/40 dark:border-white/5">
                        <button
                          type="button"
                          onClick={() => setShowOcrDebug((v) => !v)}
                          className="text-[10px] font-bold text-[#1D72B8] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          {showOcrDebug ? 'Hide Raw OCR Debug' : 'Show Raw OCR Debug (QA)'}
                        </button>
                        {showOcrDebug && (
                          <pre className="mt-1 p-2 rounded-xl bg-slate-900 text-slate-100 text-[10px] whitespace-pre-wrap break-words max-h-28 overflow-y-auto">
                            {`mime=${sharePayload.mimeType || 'unknown'} | lines=${Array.isArray(sharePayload.ocrLines) ? sharePayload.ocrLines.length : 0}\n${sharePayload.ocrText || sharePayload.text || ''}`}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sticky Bottom Bar */}
          <div className="px-5 py-3.5 pb-safe border-t border-slate-100 dark:border-white/10 flex items-center gap-2.5 bg-white dark:bg-[#0B1220]">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-[#0B1220] dark:text-white cursor-pointer"
            >
              {queueLength > 1 ? 'Skip' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 rounded-2xl bg-[#1D72B8] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : (duplicateCheck.isDuplicate ? 'Save Anyway' : 'Save Expense')}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

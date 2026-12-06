import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Receipt,
  Sparkles,
  CopyCheck
} from 'lucide-react';
import { extractSharedExpense } from '../services/shareExtractionService';
import { detectDuplicateExpense } from '../services/shareDuplicateService';
import { IS_QA } from '../utils/appBrand';

const PAYMENT_MODES = ['UPI', 'Card', 'Cash', 'Net Banking'];

function FieldBadge({ detected }) {
  return detected ? (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
      <CheckCircle2 size={10} />
      <span>Detected</span>
    </span>
  ) : (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
      Needs input
    </span>
  );
}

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
  const extraction = useMemo(() => {
    if (!sharePayload) return null;
    return extractSharedExpense(sharePayload, categories);
  }, [sharePayload, categories]);

  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [referenceId, setReferenceId] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [showOcrDebug, setShowOcrDebug] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen || !extraction) return;
    setAmount(extraction.amount !== null ? String(extraction.amount) : '');
    setDescription(extraction.merchant || '');
    setNote(extraction.note || '');
    setCategory(extraction.suggestedCategory || '');
    setPaymentMode(extraction.paymentMode || 'UPI');
    setDate(extraction.date || new Date().toISOString().slice(0, 10));
    setReferenceId(extraction.referenceId || '');
    setShowPreview(false);
    setValidationError('');
  }, [isOpen, extraction, categories]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onCancel) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  const duplicateCheck = useMemo(() => {
    if (!isOpen) return { isDuplicate: false };
    return detectDuplicateExpense(
      {
        amount: parseFloat(amount),
        date,
        merchant: description,
        paymentMode,
        referenceId
      },
      existingTransactions
    );
  }, [isOpen, amount, date, description, paymentMode, referenceId, existingTransactions]);

  if (!isOpen || !sharePayload || !extraction) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setValidationError('Please enter a valid expense amount greater than 0.');
      return;
    }
    if (!description.trim()) {
      setValidationError('Please enter a merchant or description.');
      return;
    }
    if (!category) {
      setValidationError('Please select a category.');
      return;
    }

    setSaving(true);
    setValidationError('');
    try {
      const cleanDesc = description.trim();
      const cleanNote = note.trim();
      const finalDescription = cleanNote && !cleanDesc.toLowerCase().includes(cleanNote.toLowerCase())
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
      setSaving(false);
    }
  };

  const detected = extraction.detectedFields;

  return (
    <div
      className="fixed inset-0 z-[10050] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in"
      data-testid="share-to-expense-modal"
    >
      <div className="fixed inset-0" onClick={onCancel} />
      <div className="relative w-full sm:max-w-md z-10 mt-8 sm:mt-0">
        {/* Stacked Background Card Deck when multiple transactions are queued */}
        {queueLength > 2 && (
          <div
            aria-hidden="true"
            data-testid="share-queue-deck-2"
            className="pointer-events-none absolute inset-x-7 -top-5 h-12 rounded-t-3xl bg-white/60 dark:bg-slate-800/65 backdrop-blur-md border border-slate-200/70 dark:border-white/10 shadow-md transition-all duration-300 ease-out flex items-start justify-center pt-1.5"
          >
            <span className="w-8 h-1 rounded-full bg-slate-400/40 dark:bg-white/25" />
          </div>
        )}
        {queueLength > 1 && (
          <div
            aria-hidden="true"
            data-testid="share-queue-deck-1"
            className="pointer-events-none absolute inset-x-3.5 -top-3 h-12 rounded-t-3xl bg-white/85 dark:bg-slate-800/90 backdrop-blur-md border border-slate-200/90 dark:border-white/15 shadow-lg transition-all duration-300 ease-out flex items-start justify-between px-4 pt-1.5"
          >
            <span className="text-[10px] font-bold text-[#1D72B8] dark:text-sky-300 uppercase tracking-wider">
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
          className="relative w-full max-h-[86vh] overflow-y-auto soft-blue-atmosphere rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4 border border-white/50 dark:border-white/10 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] animate-slide-up"
        >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#1D72B8]/15 text-[#1D72B8] dark:text-[#93C5FD] flex items-center justify-center">
              <Receipt size={16} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>Review Shared Expense</span>
                {queueLength > 1 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#1D72B8] text-white">
                    +{queueLength - 1} queued
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Verify extracted details before saving
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel shared expense"
            className="w-8 h-8 rounded-full bg-white/80 dark:bg-white/10 hover:bg-white flex items-center justify-center text-slate-600 dark:text-slate-300 shadow-xs cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Status Warning (Failed / Refund / Incoming / Balance / Unreadable) */}
        {extraction.statusWarning && (
          <div
            className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-700/50 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
            data-testid="share-status-warning"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <div className="font-bold">Please Check Before Saving</div>
              <p className="text-[11px] opacity-90">{extraction.statusWarning}</p>
            </div>
          </div>
        )}

        {/* Duplicate Warning */}
        {duplicateCheck.isDuplicate && (
          <div
            className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-900/25 border border-rose-200 dark:border-rose-700/50 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200"
            data-testid="share-duplicate-warning"
          >
            <CopyCheck size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
            <div>
              <div className="font-bold">Possible Duplicate Expense</div>
              <p className="text-[11px] opacity-90">{duplicateCheck.matchReason}</p>
            </div>
          </div>
        )}

        {validationError && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 text-xs font-semibold text-rose-700 dark:text-rose-200">
            {validationError}
          </div>
        )}

        {/* Amount */}
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Amount ({currency})</label>
            <FieldBadge detected={detected.amount} />
          </div>
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Enter amount"
            className="w-full text-2xl font-extrabold bg-transparent text-slate-900 dark:text-white outline-none"
          />
        </div>

        {/* Merchant / Description */}
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Merchant / Recipient</label>
            <FieldBadge detected={detected.merchant} />
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g., Swiggy, Uber, Store name"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-900 dark:text-white"
          />
        </div>

        {/* Payment Note (if user added a note during payment) */}
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">Payment Note</label>
            {detected.note ? (
              <FieldBadge detected={true} />
            ) : (
              <span className="text-[10px] font-medium text-slate-400">Optional</span>
            )}
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g., Dinner, Auto fare, Rent"
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
          />
        </div>

        {/* Category */}
        <div className="p-3.5 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1">
              <Sparkles size={12} className="text-[#1D72B8]" />
              <span>Category</span>
            </label>
            <FieldBadge detected={detected.category} />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
          >
            <option value="">Select category</option>
            {categories.map((cat) => (
              <option key={cat.id || cat.name} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* Payment Mode & Date */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Mode</label>
              <FieldBadge detected={detected.paymentMode} />
            </div>
            <select
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
            <div className="flex items-center justify-between gap-1">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Date</label>
              <FieldBadge detected={detected.date} />
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Transaction Reference ID */}
        <div className="p-3 rounded-2xl bg-white/90 dark:bg-[#111B2E]/90 border border-slate-200/70 dark:border-white/10 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">Transaction Reference / UTR</label>
            <FieldBadge detected={detected.referenceId} />
          </div>
          <input
            type="text"
            value={referenceId}
            onChange={(e) => setReferenceId(e.target.value)}
            placeholder="Optional UPI Ref / UTR"
            className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#0D1526] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-800 dark:text-slate-200"
          />
        </div>

        {/* Collapsible Original Shared Preview */}
        {(extraction.rawPreview || sharePayload.previewDataUrl) && (
          <div className="rounded-2xl bg-white/70 dark:bg-white/5 border border-slate-200/60 dark:border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="w-full px-3.5 py-2 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <span>Original Shared Content</span>
              {showPreview ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
            {showPreview && (
              <div className="px-3.5 pb-3 space-y-2 border-t border-slate-200/50 dark:border-white/5 pt-2">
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
                      className="text-[10px] font-bold text-[#1D72B8] dark:text-[#93C5FD] hover:underline cursor-pointer"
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

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-3 rounded-2xl bg-white/90 dark:bg-white/10 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 py-3 rounded-2xl bg-[#1D72B8] hover:bg-[#165c96] text-white text-xs font-bold shadow-md disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : (duplicateCheck.isDuplicate ? 'Save Anyway' : 'Save Expense')}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

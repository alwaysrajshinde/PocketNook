import React, { useState, useEffect } from 'react';
import { X, History, RotateCcw, AlertTriangle, RefreshCw, FileText, Calendar } from 'lucide-react';
import { getImportHistory, undoImportBatch } from '../../services/import/importService';
import { useAuth } from '../../context/AuthContext';
import BottomSheet from '../common/BottomSheet';

export default function ImportHistoryModal({ isOpen, onClose, onUndoComplete }) {
  const { user } = useAuth();
  const userId = user?.uid || user?.id || 'guest';

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [undoingBatchId, setUndoingBatchId] = useState(null);
  const [confirmBatch, setConfirmBatch] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    try {
      const logs = await getImportHistory(userId);
      setHistory(logs);
    } catch (e) {
      console.warn('Could not load import logs:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadHistory();
      setConfirmBatch(null);
      setStatusMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConfirmUndo = async (batch) => {
    setUndoingBatchId(batch.id);
    setStatusMsg('');
    try {
      const res = await undoImportBatch(userId, batch.id);
      setStatusMsg(`Successfully reverted ${res.deletedCount} transactions from "${batch.filename}".`);
      setConfirmBatch(null);
      await loadHistory();
      if (onUndoComplete) onUndoComplete();
    } catch (err) {
      setStatusMsg(`Failed to revert: ${err.message}`);
    } finally {
      setUndoingBatchId(null);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Import History & Safe Undo"
      subtitle="View previous imports or safely revert records"
      icon={<History size={18} />}
      maxWidthClass="sm:max-w-2xl"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-300 dark:hover:bg-white/15 transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Status notification */}
        {statusMsg && (
          <div className="px-4 py-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/40 text-xs text-blue-700 dark:text-blue-300 flex items-center justify-between">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg('')} className="cursor-pointer"><X size={14} /></button>
          </div>
        )}

        {/* List Content */}
        <div className="space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 text-xs">
              <RefreshCw size={20} className="animate-spin text-[#1D72B8]" />
              <span>Loading import history...</span>
            </div>
          ) : history.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center mx-auto text-slate-300">
                <FileText size={24} />
              </div>
              <p className="text-xs font-semibold">No previous import batches found.</p>
              <p className="text-[11px]">When you import spreadsheets or bank statements, they will appear here with 1-click undo.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {history.map(batch => (
                <div
                  key={batch.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    batch.undone
                      ? 'border-slate-100 dark:border-white/5 bg-slate-50/40 dark:bg-white/[0.01] opacity-60'
                      : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#111B2E] shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {batch.filename || 'Pasted Transactions'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-900/40 text-[#1D72B8] dark:text-[#60A5FA] capitalize">
                          {batch.bank_name || batch.source}
                        </span>
                        {batch.undone ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-white/10 text-slate-400">
                            Reverted
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} />
                          {batch.created_at ? new Date(batch.created_at).toLocaleString() : 'N/A'}
                        </span>
                        <span>•</span>
                        <span>{batch.imported_count || batch.transaction_ids?.length || 0} transactions</span>
                      </div>
                    </div>

                    {!batch.undone && (
                      <button
                        type="button"
                        onClick={() => setConfirmBatch(batch)}
                        className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RotateCcw size={13} />
                        <span>Undo Import</span>
                      </button>
                    )}
                  </div>

                  {/* Confirmation Sub-card */}
                  {confirmBatch?.id === batch.id && (
                    <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200/80 space-y-2 text-xs text-rose-800 dark:text-rose-300">
                      <div className="flex items-center gap-1.5 font-bold">
                        <AlertTriangle size={15} />
                        <span>Confirm Undo for this batch?</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        This will safely remove {batch.imported_count || batch.transaction_ids?.length || 0} transactions imported from <strong>{batch.filename}</strong>. Your manually created records and other imports will remain 100% untouched.
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={undoingBatchId === batch.id}
                          onClick={() => handleConfirmUndo(batch)}
                          className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold"
                        >
                          {undoingBatchId === batch.id ? 'Reverting...' : 'Yes, Revert These Transactions'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmBatch(null)}
                          className="px-3 py-1 bg-white border border-slate-200 text-slate-600 rounded-lg text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

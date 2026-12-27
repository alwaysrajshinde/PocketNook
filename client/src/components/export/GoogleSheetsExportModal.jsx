import React, { useState, useEffect } from 'react';
import {
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Check,
  WifiOff,
  Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import CustomDropdown from '../CustomDropdown';
import BottomSheet from '../common/BottomSheet';
import {
  requestGoogleSheetsAccess,
  getCachedToken,
  clearToken,
  getSavedSheetConfig,
  clearSheetConfig,
  executeGoogleSheetsExport,
  filterTransactionsForExport
} from '../../services/googleSheetsService';

export default function GoogleSheetsExportModal({
  isOpen,
  onClose,
  transactions = [],
  selectedMonth = new Date().toISOString().slice(0, 7),
  availableMonths = []
}) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [exportScope, setExportScope] = useState('all'); // 'all' | 'current_month' | 'selected_month' | 'date_range'
  const [targetMonth, setTargetMonth] = useState(selectedMonth || new Date().toISOString().slice(0, 7));
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [destination, setDestination] = useState('create_new'); // 'create_new' | 'update_existing'
  const [existingConfig, setExistingConfig] = useState(null);

  const [isAuthorized, setIsAuthorized] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);

  const [errorMsg, setErrorMsg] = useState(null);
  const [exportResult, setExportResult] = useState(null);

  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isOpen && user) {
      const uid = user.uid || user.id || 'default_user';
      setIsAuthorized(Boolean(getCachedToken(uid)));

      const saved = getSavedSheetConfig(uid);
      if (saved && saved.spreadsheetId) {
        setExistingConfig(saved);
        setDestination('update_existing');
      } else {
        setExistingConfig(null);
        setDestination('create_new');
      }

      setErrorMsg(null);
      setExportResult(null);
      setProgressPercent(0);
      setProgressMsg('');
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const uid = user?.uid || user?.id || 'default_user';
  const currentFilteredCount = filterTransactionsForExport(transactions, exportScope, {
    selectedMonth: targetMonth,
    startDate,
    endDate
  }).length;

  const handleAuthorize = async () => {
    if (!isOnline) {
      showToast('Internet required to authorize Google Sheets', 'error');
      return;
    }
    try {
      setAuthorizing(true);
      setErrorMsg(null);
      await requestGoogleSheetsAccess(uid, user?.email);
      setIsAuthorized(true);
      showToast('Google Sheets connected!', 'success');
    } catch (err) {
      setErrorMsg(err.message || 'Failed to authorize Google Sheets access');
    } finally {
      setAuthorizing(false);
    }
  };

  const handleUnlinkSheet = () => {
    clearSheetConfig(uid);
    clearToken(uid);
    setExistingConfig(null);
    setDestination('create_new');
    setIsAuthorized(false);
    setExportResult(null);
    showToast('Linked Google Sheet disconnected', 'info');
  };

  const handleExecuteExport = async () => {
    if (!isOnline) {
      setErrorMsg('Internet connection required to sync with Google Sheets.');
      return;
    }
    if (currentFilteredCount === 0) {
      setErrorMsg('No transactions match the selected filter.');
      return;
    }

    try {
      setExporting(true);
      setErrorMsg(null);
      setExportResult(null);
      setProgressPercent(5);
      setProgressMsg('Starting export...');

      const userName = user?.name || user?.displayName || 'Personal';

      const result = await executeGoogleSheetsExport({
        userId: uid,
        userEmail: user?.email,
        userName,
        transactions,
        exportScope,
        filterOptions: {
          selectedMonth: targetMonth,
          startDate,
          endDate
        },
        destination,
        existingSpreadsheetId: destination === 'update_existing' ? existingConfig?.spreadsheetId : null,
        onProgress: (msg, pct) => {
          setProgressMsg(msg);
          setProgressPercent(pct);
        }
      });

      setExportResult(result);
      setIsAuthorized(true);
      setExistingConfig({
        spreadsheetId: result.spreadsheetId,
        spreadsheetUrl: result.spreadsheetUrl,
        title: result.title,
        lastExportedAt: new Date().toISOString(),
        lastExportCount: result.count
      });
      showToast(`Exported ${result.count} transactions to Google Sheets!`, 'success');
    } catch (err) {
      const msg = err?.message || 'Export failed. Please try again.';
      if (/401|expired|unauthorized/i.test(msg)) {
        clearToken(uid);
        setIsAuthorized(false);
      }
      setErrorMsg(msg);
    } finally {
      setExporting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={() => !exporting && onClose()}
      title="Google Sheets Sync"
      subtitle={`${currentFilteredCount} ${currentFilteredCount === 1 ? 'transaction' : 'transactions'} ready`}
      maxWidthClass="sm:max-w-lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleExecuteExport}
            disabled={exporting || currentFilteredCount === 0 || !isOnline}
            className="px-5 py-2.5 rounded-xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {exporting && <RefreshCw size={13} className="animate-spin" />}
            <span>{exporting ? 'Syncing...' : destination === 'update_existing' ? 'Sync Now' : 'Export to Sheets'}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {!isOnline && (
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs flex items-center gap-2">
            <WifiOff size={15} className="shrink-0" />
            <span>Offline — reconnect to sync with Google Sheets.</span>
          </div>
        )}

        {/* Google Account Connection */}
        <div className="p-3.5 rounded-2xl bg-[#F4F7FB] dark:bg-white/[0.04] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#0B1220] dark:text-white truncate">
              {user?.name || 'Google Account'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {user?.email || 'Not signed in'}
            </div>
          </div>

          {isAuthorized ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
              <Check size={11} strokeWidth={3} />
              <span>Authorized</span>
            </span>
          ) : (
            <button
              type="button"
              data-testid="sheets-authorize-btn"
              onClick={handleAuthorize}
              disabled={authorizing || !isOnline}
              className="px-3 py-1.5 rounded-xl bg-[#1D72B8] hover:bg-[#165C96] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {authorizing ? <RefreshCw size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
              <span>Connect</span>
            </button>
          )}
        </div>

        {/* Scope Filter */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Export Scope
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'all', label: 'All Transactions' },
              { id: 'current_month', label: `This Month (${selectedMonth})` },
              { id: 'selected_month', label: 'Specific Month' },
              { id: 'date_range', label: 'Date Range' }
            ].map((opt) => {
              const isSelected = exportScope === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setExportScope(opt.id)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-bold text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#1D72B8] text-white'
                      : 'bg-[#F4F7FB] dark:bg-white/[0.04] text-[#0B1220] dark:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {exportScope === 'selected_month' && (
            <CustomDropdown
              value={targetMonth}
              onChange={(val) => setTargetMonth(val)}
              options={availableMonths.map((m) => ({ value: m, label: m }))}
              ariaLabel="Choose Month for Export"
              className="w-full pt-1"
            />
          )}

          {exportScope === 'date_range' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-[#F4F7FB] dark:bg-white/[0.05] text-[#0B1220] dark:text-white focus:outline-none"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl bg-[#F4F7FB] dark:bg-white/[0.05] text-[#0B1220] dark:text-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Destination */}
        <div className="space-y-2">
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Destination
          </label>
          <div className="divide-y divide-slate-100 dark:divide-white/5">
            {existingConfig?.spreadsheetId && (
              <div className="py-2.5 flex items-center justify-between gap-2">
                <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                  <input
                    type="radio"
                    name="dest"
                    checked={destination === 'update_existing'}
                    onChange={() => setDestination('update_existing')}
                    className="accent-[#1D72B8]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0B1220] dark:text-white">
                      Update Linked Sheet
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {existingConfig.title || 'PocketNook Spreadsheet'}
                    </div>
                  </div>
                </label>

                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={existingConfig.spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded-lg text-[#1D72B8] dark:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-white/10"
                    title="Open in Google Sheets"
                  >
                    <ExternalLink size={14} />
                  </a>
                  <button
                    type="button"
                    onClick={handleUnlinkSheet}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    title="Unlink spreadsheet"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            )}

            <label className="py-2.5 flex items-center gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="dest"
                checked={destination === 'create_new'}
                onChange={() => setDestination('create_new')}
                className="accent-[#1D72B8]"
              />
              <div>
                <div className="text-xs font-bold text-[#0B1220] dark:text-white">
                  Create New Spreadsheet
                </div>
                <div className="text-[11px] text-slate-400">
                  Transactions + Monthly Summary tabs
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* Live Progress */}
        {exporting && (
          <div className="p-3.5 rounded-2xl bg-[#F4F7FB] dark:bg-white/[0.04] space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-[#1D72B8] dark:text-[#60A5FA]">
              <span>{progressMsg || 'Syncing...'}</span>
              <span className="tabular-nums">{progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#1D72B8] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Error */}
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span className="min-w-0 break-words">{errorMsg}</span>
          </div>
        )}

        {/* Success */}
        {exportResult && (
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
              <CheckCircle2 size={16} />
              <span>{exportResult.count} transactions synced to Google Sheets</span>
            </div>
            <a
              href={exportResult.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <span>Open in Google Sheets</span>
              <ExternalLink size={14} />
            </a>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

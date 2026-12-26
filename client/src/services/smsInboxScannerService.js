import { Capacitor, registerPlugin } from '@capacitor/core';
import { parseSmsNotification } from './smsParserService.js';
import { detectDuplicateExpense } from './shareDuplicateService.js';
import { getCurrentUserId } from './api.js';
import { isFinancialTransactionSms, splitPastedSmsBatch, buildHashedSmsFingerprint } from '../utils/smsBatchFilter.js';

export { isFinancialTransactionSms, splitPastedSmsBatch };

const SmsScanner = registerPlugin('SmsScanner');
const SCANNED_SMS_KEY_PREFIX = 'pn_scanned_sms_ids';
const MAX_STORED_FINGERPRINTS = 500;

export function isNativeSmsScanSupported() {
  return typeof window !== 'undefined' && Capacitor.isNativePlatform();
}

export async function checkSmsPermission() {
  if (!isNativeSmsScanSupported()) return false;
  try {
    const res = await SmsScanner.checkPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function requestSmsPermission() {
  if (!isNativeSmsScanSupported()) return false;
  try {
    const res = await SmsScanner.requestPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function scanNativeSmsInbox({ daysBack = 30, limit = 150 } = {}) {
  if (!isNativeSmsScanSupported()) return [];
  const res = await SmsScanner.scanInbox({ daysBack, limit });
  return Array.isArray(res?.messages) ? res.messages : [];
}

function getScopedSmsKey(userId = getCurrentUserId()) {
  return `${SCANNED_SMS_KEY_PREFIX}_${userId || 'guest'}`;
}

export function getScannedSmsFingerprints(userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const key = getScopedSmsKey(userId);
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return new Set();
    // Purge any legacy plaintext fingerprints containing '|'
    const hashedOnly = parsed.filter((fp) => typeof fp === 'string' && fp.startsWith('h_') && !fp.includes('|'));
    if (hashedOnly.length !== parsed.length) {
      localStorage.setItem(key, JSON.stringify(hashedOnly));
    }
    return new Set(hashedOnly);
  } catch {
    return new Set();
  }
}

export function markSmsBatchImported(fingerprints = [], userId = getCurrentUserId()) {
  if (typeof localStorage === 'undefined' || !Array.isArray(fingerprints) || fingerprints.length === 0) return;
  try {
    const hashed = fingerprints.filter((fp) => typeof fp === 'string' && fp.startsWith('h_'));
    if (hashed.length === 0) return;
    const existing = Array.from(getScannedSmsFingerprints(userId));
    const merged = Array.from(new Set([...hashed, ...existing])).slice(0, MAX_STORED_FINGERPRINTS);
    localStorage.setItem(getScopedSmsKey(userId), JSON.stringify(merged));
  } catch {}
}

export function buildSmsFingerprint(msg = {}, parsed = {}) {
  return buildHashedSmsFingerprint(msg, parsed);
}

/**
 * Parses a batch of SMS messages into reviewable expense items with duplicate detection.
 */
export function parseSmsBatch(messages = [], existingTransactions = [], userId = getCurrentUserId()) {
  const importedSet = getScannedSmsFingerprints(userId);
  const results = [];

  for (const msg of messages) {
    const body = String(msg?.body || '').trim();
    if (!isFinancialTransactionSms(body)) continue;

    const parsed = parseSmsNotification(body);
    if (!parsed?.success || !parsed.amount || parsed.amount <= 0) continue;

    // Prefer the real SMS timestamp if parser defaulted to today without an explicit SMS date
    let resolvedDate = parsed.date;
    if (msg.dateMs && Number.isFinite(Number(msg.dateMs))) {
      const smsDate = new Date(Number(msg.dateMs));
      const y = smsDate.getFullYear();
      const m = String(smsDate.getMonth() + 1).padStart(2, '0');
      const d = String(smsDate.getDate()).padStart(2, '0');
      const localSmsDate = `${y}-${m}-${d}`;
      if (!parsed.hasExplicitDate) {
        resolvedDate = localSmsDate;
      }
    }

    const fingerprint = buildSmsFingerprint(msg, { ...parsed, date: resolvedDate });
    const dup = detectDuplicateExpense(
      {
        amount: parsed.amount,
        description: parsed.merchant,
        date: resolvedDate
      },
      existingTransactions
    );

    const alreadyAdded = importedSet.has(fingerprint) || Boolean(dup?.isDuplicate);

    results.push({
      fingerprint,
      address: msg.address || 'Bank SMS',
      rawBody: body,
      amount: parsed.amount,
      description: parsed.merchant || parsed.category || 'SMS Expense',
      category: parsed.category || 'Miscellaneous',
      payment_mode: parsed.paymentMode || 'UPI',
      date: resolvedDate,
      type: parsed.type === 'income' ? 'income' : 'expense',
      is_refund: parsed.type === 'refund',
      confidence: parsed.confidence || 0.8,
      alreadyAdded,
      duplicateReason: importedSet.has(fingerprint)
        ? 'Previously imported from SMS'
        : (dup?.matchReason || ''),
      selected: !alreadyAdded
    });
  }

  return results;
}

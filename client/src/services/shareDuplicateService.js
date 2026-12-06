/**
 * Share-to-Expense Duplicate Detection Service
 *
 * Priority:
 *  1. Exact Transaction Reference ID / UTR match
 *  2. Amount + Date + Merchant + Payment Mode match
 *
 * Never silently discards a transaction; returns match metadata so the
 * Review Screen can warn the user and let them decide.
 */

function normalizeStr(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function merchantsMatch(candidateMerchant, existingDescription) {
  const a = normalizeStr(candidateMerchant);
  const b = normalizeStr(existingDescription);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  const tokensA = a.split(' ').filter((t) => t.length >= 3);
  const tokensB = new Set(b.split(' ').filter((t) => t.length >= 3));
  if (tokensA.length === 0 || tokensB.size === 0) return false;

  return tokensA.some((tok) => tokensB.has(tok));
}

function normalizeMode(mode) {
  return String(mode || '').toLowerCase().replace(/\s+/g, '').trim();
}

export function detectDuplicateExpense(candidate = {}, existingTransactions = []) {
  if (!Array.isArray(existingTransactions) || existingTransactions.length === 0) {
    return { isDuplicate: false, matchReason: null, matchedTransaction: null };
  }

  const refId = String(candidate.referenceId || '').trim().toLowerCase();

  // Priority 1: Transaction Reference ID / UTR match
  if (refId && refId.length >= 6) {
    const refMatch = existingTransactions.find((tx) => {
      if (!tx) return false;
      const txRef = String(tx.reference_id || tx.utr || '').trim().toLowerCase();
      if (txRef && txRef === refId) return true;
      const notes = String(tx.notes || '').toLowerCase();
      const desc = String(tx.description || '').toLowerCase();
      return notes.includes(refId) || desc.includes(refId);
    });

    if (refMatch) {
      return {
        isDuplicate: true,
        matchReason: `Matches existing transaction reference ID (${candidate.referenceId})`,
        priority: 1,
        matchedTransaction: refMatch
      };
    }
  }

  // Priority 2: Amount + Date + Merchant + Payment Mode
  const candAmount = Number(candidate.amount);
  const candDate = String(candidate.date || '').slice(0, 10);
  const candMerchant = candidate.merchant || candidate.description || '';
  const candMode = normalizeMode(candidate.paymentMode || candidate.payment_mode);

  if (Number.isFinite(candAmount) && candAmount > 0 && candDate) {
    const fuzzyMatch = existingTransactions.find((tx) => {
      if (!tx) return false;
      const txAmount = Math.abs(Number(tx.amount) || 0);
      if (Math.abs(txAmount - candAmount) > 0.01) return false;

      const txDate = String(tx.date || '').slice(0, 10);
      if (txDate !== candDate) return false;

      const txMode = normalizeMode(tx.payment_mode || tx.payment_method);
      if (candMode && txMode && candMode !== txMode) return false;

      return merchantsMatch(candMerchant, tx.description);
    });

    if (fuzzyMatch) {
      return {
        isDuplicate: true,
        matchReason: `Similar expense already logged on ${candDate} for ${candAmount} (${fuzzyMatch.description || 'Existing entry'})`,
        priority: 2,
        matchedTransaction: fuzzyMatch
      };
    }
  }

  return { isDuplicate: false, matchReason: null, matchedTransaction: null };
}

export default { detectDuplicateExpense };

const OTP_RE = /\b(otp|one[- ]time[- ]password|verification code|auth code|passcode|login code|do not share|never share|2fa)\b/i;
const PROMO_RE = /\b(pre-?approved|apply now|claim now|congratulations|win up to|cashback offer|use code|flat \d+%|unsubscribe|avail loan)\b/i;
const TX_ACTION_RE = /\b(debited|spent|paid|sent|withdrawn|credited|received|deducted|charged|purchased|transferred|upi|vpa|a\/c|acct|card ending|xx\d{2,4})\b/i;
const FAILED_RE = /\b(failed|declined|unsuccessful|cancelled|canceled|could not be processed|timed out)\b/i;

/**
 * Filters out OTPs, failed alerts, and promotional spam while keeping real bank/UPI alerts.
 */
export function isFinancialTransactionSms(body = '') {
  const text = String(body || '').trim();
  if (text.length < 12) return false;
  if (OTP_RE.test(text)) return false;
  if (FAILED_RE.test(text)) return false;
  if (PROMO_RE.test(text) && !/\b(debited|credited|paid|spent|withdrawn|deducted)\b/i.test(text)) return false;
  return TX_ACTION_RE.test(text);
}

/**
 * Splits a multi-SMS pasted text block into individual SMS messages.
 */
export function splitPastedSmsBatch(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return [];
  const blocks = text
    .split(/\n{2,}|(?=\b(?:Rs\.?|INR|₹|Dear Customer|Alert:|HDFC|ICICI|SBI|Axis|Kotak|UPI)\b(?=.*(?:debited|credited|spent|paid|sent)))/i)
    .map((b) => b.trim())
    .filter((b) => b.length >= 10);
  return blocks.map((body, idx) => ({
    id: `paste_${idx}`,
    address: 'Pasted SMS',
    body,
    dateMs: Date.now()
  }));
}

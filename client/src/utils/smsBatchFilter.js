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

/**
 * Non-reversible 128-bit digest so zero plaintext SMS content is stored in localStorage.
 */
export function hashSmsText(input = '') {
  const str = String(input || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (ch * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (ch ^ (i << 3)), 0x27d4eb2f) >>> 0;
  }
  return [h1, h2, h3, h4].map((n) => n.toString(16).padStart(8, '0')).join('');
}

export function buildHashedSmsFingerprint(msg = {}, parsed = {}) {
  const dateStr = parsed.date || (msg.dateMs ? new Date(msg.dateMs).toISOString().slice(0, 10) : '');
  const amt = Math.round((parseFloat(parsed.amount) || 0) * 100);
  const normalizedBody = String(msg.body || '').toLowerCase().replace(/\s+/g, ' ').trim();
  const digest = hashSmsText(`${msg.id || ''}|${dateStr}|${amt}|${normalizedBody}`);
  return `h_${digest}`;
}

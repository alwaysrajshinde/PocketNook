import { getTransactions, getCurrentUserId, updateSettings } from './api';

export const SPEED_CHIPS_KEY = 'expense_tracker_speed_chips';
export const SPEED_CHIPS_EVENT = 'expense_tracker_speed_chips_changed';

function getScopedSpeedChipsKey(userId = getCurrentUserId()) {
  return `${SPEED_CHIPS_KEY}_${userId || 'guest'}`;
}

function getScopedSpeedChipsTsKey(userId = getCurrentUserId()) {
  return `${SPEED_CHIPS_KEY}_ts_${userId || 'guest'}`;
}

export const DEFAULT_SPEED_CHIPS = [
  { id: 'sc_chai', label: 'Chai', icon: '☕', amount: 20, category: 'Food & Dining', paymentMode: 'UPI' },
  { id: 'sc_lunch', label: 'Lunch', icon: '🍱', amount: 120, category: 'Food & Dining', paymentMode: 'UPI' },
  { id: 'sc_auto', label: 'Auto', icon: '🛺', amount: 50, category: 'Transportation', paymentMode: 'Cash' },
  { id: 'sc_milk', label: 'Milk', icon: '🥛', amount: 35, category: 'Groceries', paymentMode: 'UPI' },
  { id: 'sc_snacks', label: 'Snacks', icon: '🥪', amount: 60, category: 'Food & Dining', paymentMode: 'UPI' }
];

export const CHIP_EMOJI_OPTIONS = ['☕', '🍱', '🛺', '🥛', '🥪', '🚕', '🚇', '🛒', '⚡', '🎬', '💊', '💳'];

export function loadSpeedChips(userId = getCurrentUserId()) {
  try {
    const scoped = localStorage.getItem(getScopedSpeedChipsKey(userId));
    if (scoped) {
      const parsed = JSON.parse(scoped);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (e) {}
  return DEFAULT_SPEED_CHIPS;
}

export function saveSpeedChips(chips, userId = getCurrentUserId()) {
  try {
    const now = Date.now();
    const payload = JSON.stringify(chips);
    localStorage.setItem(getScopedSpeedChipsKey(userId), payload);
    localStorage.setItem(getScopedSpeedChipsTsKey(userId), String(now));
    localStorage.removeItem(SPEED_CHIPS_KEY);
    window.dispatchEvent(new Event(SPEED_CHIPS_EVENT));
    updateSettings({
      speed_chips_json: payload,
      speed_chips_updated_at: String(now)
    }).catch(() => {});
  } catch (e) {}
}

export function resetSpeedChips(userId = getCurrentUserId()) {
  try {
    const now = Date.now();
    localStorage.removeItem(getScopedSpeedChipsKey(userId));
    localStorage.setItem(getScopedSpeedChipsTsKey(userId), String(now));
    localStorage.removeItem(SPEED_CHIPS_KEY);
    window.dispatchEvent(new Event(SPEED_CHIPS_EVENT));
    updateSettings({
      speed_chips_json: JSON.stringify(DEFAULT_SPEED_CHIPS),
      speed_chips_updated_at: String(now)
    }).catch(() => {});
  } catch (e) {}
  return DEFAULT_SPEED_CHIPS;
}

export function hydrateSpeedChipsFromSettings(settings = {}, userId = getCurrentUserId()) {
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(SPEED_CHIPS_KEY); } catch {}
  }
  if (!settings?.speed_chips_json || typeof localStorage === 'undefined') {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SPEED_CHIPS_EVENT));
    return;
  }
  try {
    const cloudChips = JSON.parse(settings.speed_chips_json);
    if (!Array.isArray(cloudChips) || cloudChips.length === 0) return;
    const key = getScopedSpeedChipsKey(userId);
    const tsKey = getScopedSpeedChipsTsKey(userId);
    const localTs = Number(localStorage.getItem(tsKey) || 0);
    const cloudTs = Number(settings.speed_chips_updated_at || 0);
    const hasLocal = Boolean(localStorage.getItem(key));

    if (!hasLocal || cloudTs > localTs || (cloudTs === 0 && localTs === 0)) {
      const payload = JSON.stringify(cloudChips);
      localStorage.setItem(key, payload);
      if (cloudTs > 0) localStorage.setItem(tsKey, String(cloudTs));
      window.dispatchEvent(new Event(SPEED_CHIPS_EVENT));
    } else if (localTs > cloudTs && hasLocal) {
      updateSettings({
        speed_chips_json: localStorage.getItem(key),
        speed_chips_updated_at: String(localTs)
      }).catch(() => {});
    }
  } catch (e) {}
}

function pickEmoji(label = '', category = '') {
  const text = `${label} ${category}`.toLowerCase();
  if (/chai|tea|coffee|cafe/.test(text)) return '☕';
  if (/lunch|dinner|breakfast|meal|thali|food|swiggy|zomato/.test(text)) return '🍱';
  if (/auto|rickshaw|cab|uber|ola|rapido|taxi/.test(text)) return '🛺';
  if (/metro|train|bus|travel|transport|petrol|fuel/.test(text)) return '🚇';
  if (/milk|dairy|grocery|groceries|veg|fruit|blinkit|zepto/.test(text)) return '🥛';
  if (/snack|bakery|juice|fast/.test(text)) return '🥪';
  if (/shop|amazon|flipkart|mall/.test(text)) return '🛒';
  if (/bill|electric|recharge|wifi|internet/.test(text)) return '⚡';
  if (/movie|film|netflix|entertain/.test(text)) return '🎬';
  if (/med|pharma|health|doctor/.test(text)) return '💊';
  return '💳';
}

/**
 * Analyzes recent expenses and returns up to 5 smart Speed Chip suggestions
 * ranked by frequency and recency.
 */
export async function analyzeTransactionsForSpeedChips() {
  const data = await getTransactions({ limit: 150 });
  const txs = (data?.transactions || []).filter((tx) => !tx.is_refund && parseFloat(tx.amount) > 0);
  if (txs.length === 0) return [];

  const buckets = new Map();
  txs.forEach((tx, idx) => {
    const rawLabel = (tx.description || tx.category || 'Expense').trim();
    const key = rawLabel.toLowerCase();
    const amt = Math.round(parseFloat(tx.amount) || 0);
    if (!amt) return;

    const existing = buckets.get(key) || {
      label: rawLabel.length > 16 ? rawLabel.slice(0, 16) : rawLabel,
      category: tx.category || 'Other',
      paymentMode: tx.payment_mode || 'UPI',
      count: 0,
      recencyScore: 0,
      amounts: new Map()
    };

    existing.count += 1;
    existing.recencyScore += Math.max(1, 30 - idx) * 0.1;
    existing.amounts.set(amt, (existing.amounts.get(amt) || 0) + 1);
    buckets.set(key, existing);
  });

  return [...buckets.values()]
    .sort((a, b) => (b.count * 2 + b.recencyScore) - (a.count * 2 + a.recencyScore))
    .slice(0, 5)
    .map((b, index) => {
      // Pick the most frequent amount for this habit
      let bestAmt = 50;
      let bestCount = -1;
      for (const [amt, cnt] of b.amounts.entries()) {
        if (cnt > bestCount) {
          bestAmt = amt;
          bestCount = cnt;
        }
      }
      return {
        id: `sc_auto_${Date.now()}_${index}`,
        label: b.label,
        icon: pickEmoji(b.label, b.category),
        amount: bestAmt,
        category: b.category,
        paymentMode: b.paymentMode,
        count: b.count
      };
    });
}

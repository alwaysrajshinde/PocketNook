function extractTimestampMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'object') {
    if (typeof val.toMillis === 'function') return val.toMillis();
    if (typeof val.seconds === 'number') return val.seconds * 1000;
  }
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

function extractIdTimestampMs(id) {
  if (!id) return 0;
  const match = String(id).match(/^TX-(\d{10,15})/);
  return match ? Number(match[1]) : 0;
}

/**
 * Deterministic comparator: newest calendar date first, then most recently created/updated entry first.
 */
export function compareTransactionsNewestFirst(a = {}, b = {}) {
  const dateA = String(a.date || '');
  const dateB = String(b.date || '');
  if (dateA !== dateB) {
    const msA = Date.parse(dateA) || 0;
    const msB = Date.parse(dateB) || 0;
    if (msA !== msB) return msB - msA;
    return dateB.localeCompare(dateA);
  }

  const tsA = Math.max(
    extractTimestampMs(a.created_at),
    extractIdTimestampMs(a.id),
    extractTimestampMs(a.updated_at)
  );
  const tsB = Math.max(
    extractTimestampMs(b.created_at),
    extractIdTimestampMs(b.id),
    extractTimestampMs(b.updated_at)
  );
  if (tsA !== tsB) return tsB - tsA;

  return String(b.id || '').localeCompare(String(a.id || ''));
}

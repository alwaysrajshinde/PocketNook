const IN_FLIGHT_CREATE_TX = new Map();
const RECENT_CREATED_TX = new Map();
export const CREATE_DEDUP_WINDOW_MS = 1200;

export function getCreateTxFingerprint(userId, data = {}) {
  if (data.idempotencyKey) return `key:${String(data.idempotencyKey)}`;
  return JSON.stringify([
    userId || 'guest',
    Math.round((parseFloat(data.amount) || 0) * 100) / 100,
    String(data.category || '').trim(),
    String(data.date || '').trim(),
    String(data.description || '').trim(),
    String(data.payment_mode || data.payment_method || '').trim(),
    String(data.type || 'expense').trim(),
    Boolean(data.is_refund),
    Boolean(data.is_transfer)
  ]);
}

/**
 * Deduplicates concurrent or rapid-fire transaction creation calls with identical payloads.
 */
export function runDeduplicatedCreate(userId, data, executor) {
  const isNewTx = !data?.id;
  if (!isNewTx) return executor();

  const fingerprint = getCreateTxFingerprint(userId, data);

  if (IN_FLIGHT_CREATE_TX.has(fingerprint)) {
    return IN_FLIGHT_CREATE_TX.get(fingerprint);
  }

  const recent = RECENT_CREATED_TX.get(fingerprint);
  if (recent && Date.now() - recent.timestamp < CREATE_DEDUP_WINDOW_MS) {
    return Promise.resolve(recent.tx);
  }

  const promise = Promise.resolve()
    .then(() => executor())
    .then((created) => {
      const now = Date.now();
      RECENT_CREATED_TX.set(fingerprint, { tx: created, timestamp: now });
      for (const [k, v] of RECENT_CREATED_TX.entries()) {
        if (now - v.timestamp > 5000) RECENT_CREATED_TX.delete(k);
      }
      return created;
    })
    .finally(() => {
      IN_FLIGHT_CREATE_TX.delete(fingerprint);
    });

  IN_FLIGHT_CREATE_TX.set(fingerprint, promise);
  return promise;
}

/**
 * Share-to-Expense Native Bridge & Non-Overwriting FIFO Queue
 *
 * Handles both:
 *  - Cold launch (pulling buffered shares via ShareTarget.getPendingShares)
 *  - Warm launch (listening for live 'shareReceived' events)
 *
 * Guarantees that a newly shared item never overwrites or duplicates an
 * unreviewed pending item.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';

const NativeShareTarget = registerPlugin('ShareTarget');

let pendingQueue = [];
let processingShare = null;
const listeners = new Set();
const processingListeners = new Set();
let bridgeInitialized = false;

function getNativeShareTarget() {
  if (typeof window === 'undefined') return null;
  if (window.Capacitor?.Plugins?.ShareTarget) return window.Capacitor.Plugins.ShareTarget;
  if (Capacitor.isNativePlatform()) return NativeShareTarget;
  return null;
}

function notify() {
  const snapshot = [...pendingQueue];
  listeners.forEach((fn) => {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getPendingShareQueue() {
  return [...pendingQueue];
}

function notifyProcessing() {
  processingListeners.forEach((fn) => {
    try {
      fn(processingShare);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeShareQueue(listener) {
  listeners.add(listener);
  listener([...pendingQueue]);
  return () => listeners.delete(listener);
}

export function subscribeShareProcessing(listener) {
  processingListeners.add(listener);
  listener(processingShare);
  return () => processingListeners.delete(listener);
}

export function enqueueSharePayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const shareId = payload.shareId || `share_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Prevent duplicating an already queued shareId
  if (pendingQueue.some((item) => item.shareId === shareId)) {
    return false;
  }

  pendingQueue = [
    ...pendingQueue,
    {
      shareId,
      type: payload.type === 'image' ? 'image' : 'text',
      text: typeof payload.text === 'string' ? payload.text : '',
      ocrText: typeof payload.ocrText === 'string' ? payload.ocrText : '',
      ocrLines: Array.isArray(payload.ocrLines) ? payload.ocrLines : null,
      previewDataUrl: typeof payload.previewDataUrl === 'string' ? payload.previewDataUrl : null,
      mimeType: payload.mimeType || null,
      receivedAt: payload.receivedAt || Date.now()
    }
  ];
  if (processingShare && processingShare.shareId === shareId) {
    processingShare = null;
    notifyProcessing();
  }
  notify();
  return true;
}

export async function completeCurrentShare(shareId) {
  if (!shareId && pendingQueue.length > 0) {
    shareId = pendingQueue[0].shareId;
  }
  pendingQueue = pendingQueue.filter((item) => item.shareId !== shareId);
  notify();

  const native = getNativeShareTarget();
  if (native && typeof native.acknowledgeShare === 'function' && shareId) {
    try {
      await native.acknowledgeShare({ shareId });
    } catch {
      // Non-fatal cleanup acknowledgement
    }
  }
}

export async function pullPendingShares() {
  const native = getNativeShareTarget();
  if (!native || typeof native.getPendingShares !== 'function') return;
  try {
    const res = await native.getPendingShares();
    const items = Array.isArray(res?.shares) ? res.shares : [];
    items.forEach((item) => enqueueSharePayload(item));
  } catch {
    // Ignore if unavailable
  }
}

export async function initializeShareBridge() {
  const native = getNativeShareTarget();
  if (!native) return;

  if (!bridgeInitialized && typeof native.addListener === 'function') {
    bridgeInitialized = true;
    try {
      await native.addListener('shareProcessing', (info) => {
        processingShare = info || { type: 'image' };
        notifyProcessing();
        // Safety fallback poll in case shareReceived event fired during WebView resume
        setTimeout(() => { pullPendingShares(); }, 700);
        setTimeout(() => { pullPendingShares(); }, 1800);
      });
      await native.addListener('shareReceived', (payload) => {
        processingShare = null;
        notifyProcessing();
        enqueueSharePayload(payload);
      });
    } catch {
      bridgeInitialized = false;
    }

    // Re-check pending shares whenever app returns to foreground (warm-launch safety)
    const capApp = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.App : null;
    if (capApp && typeof capApp.addListener === 'function') {
      try {
        await capApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            pullPendingShares();
          }
        });
      } catch {}
    }
  }

  await pullPendingShares();
  // One delayed check on cold launch in case ML Kit OCR finished slightly after React mount
  setTimeout(() => { pullPendingShares(); }, 600);
}

export default {
  getPendingShareQueue,
  subscribeShareQueue,
  subscribeShareProcessing,
  enqueueSharePayload,
  completeCurrentShare,
  initializeShareBridge
};

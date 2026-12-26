import { Capacitor } from '@capacitor/core';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { getGoogleClientId } from './googleSheetsService.js';
import { getCurrentUserId } from './api.js';
import { parseSmsBatch, markSmsBatchImported } from './smsInboxScannerService.js';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const GMAIL_TOKEN_PREFIX = 'pn_gmail_token_';
const GMAIL_PREFS_PREFIX = 'pn_gmail_sync_prefs_';

let gmailSyncInFlight = null;

export function getCachedGmailToken(userId = getCurrentUserId()) {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${GMAIL_TOKEN_PREFIX}${userId}`);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.access_token && data.expires_at > Date.now() + 120000) {
      return data.access_token;
    }
  } catch {}
  return null;
}

export function saveGmailToken(userId, accessToken, expiresInSeconds = 3599) {
  if (!userId || !accessToken || typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      `${GMAIL_TOKEN_PREFIX}${userId}`,
      JSON.stringify({
        access_token: accessToken,
        expires_at: Date.now() + expiresInSeconds * 1000
      })
    );
  } catch {}
}

export function clearAllGmailTokens() {
  if (typeof window === 'undefined') return;
  try {
    const toRemove = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(GMAIL_TOKEN_PREFIX)) toRemove.push(k);
    }
    toRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {}
}

export function getGmailSyncPrefs(userId = getCurrentUserId()) {
  const defaults = { enabled: false, mode: 'auto_log', daysBack: 14, lastSyncedAt: null };
  if (!userId || typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(`${GMAIL_PREFS_PREFIX}${userId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed.enabled),
      mode: parsed.mode === 'review' ? 'review' : 'auto_log',
      daysBack: [7, 14, 30].includes(Number(parsed.daysBack)) ? Number(parsed.daysBack) : 14,
      lastSyncedAt: parsed.lastSyncedAt || null
    };
  } catch {
    return defaults;
  }
}

export function saveGmailSyncPrefs(partial, userId = getCurrentUserId()) {
  const current = getGmailSyncPrefs(userId);
  const next = { ...current, ...partial };
  if (userId && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`${GMAIL_PREFS_PREFIX}${userId}`, JSON.stringify(next));
    } catch {}
  }
  return next;
}

export function requestGmailAccess(userId, userEmail) {
  return new Promise((resolve, reject) => {
    const cached = getCachedGmailToken(userId);
    if (cached) return resolve(cached);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return reject(new Error('Internet connection required to sync Gmail alerts.'));
    }

    if (Capacitor.isNativePlatform()) {
      const clientId = getGoogleClientId();
      if (!clientId || clientId.includes('-web-client.')) {
        return reject(new Error('Google Web Client ID (VITE_GOOGLE_CLIENT_ID) is required for Gmail sync.'));
      }
      SocialLogin.initialize({ google: { webClientId: clientId } })
        .then(() => SocialLogin.login({ provider: 'google', options: { scopes: [GMAIL_SCOPE] } }))
        .then((res) => {
          const token = res?.result?.accessToken?.token || res?.result?.accessToken;
          if (!token) throw new Error('Gmail authorization did not return an access token.');
          saveGmailToken(userId, token, 3599);
          resolve(token);
        })
        .catch((err) => {
          reject(new Error(err?.message || 'Native Gmail authorization failed.'));
        });
      return;
    }

    if (typeof window === 'undefined' || !window.google?.accounts?.oauth2) {
      return reject(new Error('Google Identity Services is not loaded. Refresh and try again.'));
    }

    const clientId = getGoogleClientId();
    if (!clientId) {
      return reject(new Error('Google OAuth Client ID is not configured.'));
    }

    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: GMAIL_SCOPE,
        hint: userEmail || undefined,
        prompt: 'consent',
        callback: (response) => {
          if (response.error) {
            reject(new Error(response.error === 'access_denied'
              ? 'Gmail read-only permission was denied.'
              : `Gmail authorization failed: ${response.error_description || response.error}`));
            return;
          }
          if (response.access_token) {
            const expiresIn = response.expires_in ? parseInt(response.expires_in, 10) : 3599;
            saveGmailToken(userId, response.access_token, expiresIn);
            resolve(response.access_token);
          } else {
            reject(new Error('No access token received from Google.'));
          }
        }
      });
      tokenClient.requestAccessToken();
    } catch (err) {
      reject(new Error(err?.message || 'Could not start Gmail authorization.'));
    }
  });
}

export function decodeBase64Url(data = '') {
  if (!data) return '';
  try {
    const b64 = String(data).replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function stripHtmlTags(html = '') {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractTextFromGmailPayload(payload = {}) {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const plain = extractTextFromGmailPayload(part);
      if (plain) return plain;
    }
  }
  if (payload.mimeType === 'text/html' && payload.body?.data) {
    return stripHtmlTags(decodeBase64Url(payload.body.data));
  }
  if (payload.body?.data) {
    return stripHtmlTags(decodeBase64Url(payload.body.data));
  }
  return '';
}

export async function fetchRecentBankGmailMessages(accessToken, { daysBack = 14, maxResults = 25 } = {}) {
  const q = `(debited OR spent OR credited OR "UPI" OR "transaction" OR "payment") -OTP -verification newer_than:${daysBack}d`;
  const listUrl = `${GMAIL_API_BASE}/messages?q=${encodeURIComponent(q)}&maxResults=${maxResults}`;
  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  if (listRes.status === 401) {
    throw Object.assign(new Error('Gmail session expired. Please reconnect Gmail.'), { code: 401 });
  }
  if (!listRes.ok) {
    const errJson = await listRes.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `Gmail API error (${listRes.status})`);
  }

  const listJson = await listRes.json();
  const refs = Array.isArray(listJson.messages) ? listJson.messages : [];
  if (refs.length === 0) return [];

  const messages = [];
  for (let i = 0; i < refs.length; i += 5) {
    const chunk = refs.slice(i, i + 5);
    const fetched = await Promise.all(
      chunk.map(async (ref) => {
        try {
          const msgRes = await fetch(`${GMAIL_API_BASE}/messages/${ref.id}?format=full`, {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (!msgRes.ok) return null;
          const msg = await msgRes.json();
          const headers = msg?.payload?.headers || [];
          const subject = headers.find((h) => h.name?.toLowerCase() === 'subject')?.value || '';
          const from = headers.find((h) => h.name?.toLowerCase() === 'from')?.value || 'Gmail Alert';
          const extractedBody = extractTextFromGmailPayload(msg.payload) || msg.snippet || '';
          const combined = `${subject} ${extractedBody}`.replace(/\s+/g, ' ').trim().slice(0, 1800);
          return {
            id: `gmail_${msg.id}`,
            address: from,
            body: combined,
            dateMs: Number(msg.internalDate) || Date.now()
          };
        } catch {
          return null;
        }
      })
    );
    fetched.forEach((m) => {
      if (m) messages.push(m);
    });
  }

  return messages;
}

/**
 * Fetches & parses recent bank/UPI Gmail alerts.
 * In interactive=false (background/resume), only runs if a valid cached token exists.
 */
export async function syncGmailTransactions({
  userId = getCurrentUserId(),
  userEmail = '',
  existingTransactions = [],
  onSaveTransaction = null,
  interactive = false,
  autoLogIfEnabled = true
} = {}) {
  if (!userId) return { items: [], addedCount: 0, skippedDuplicates: 0 };
  if (gmailSyncInFlight) return gmailSyncInFlight;

  gmailSyncInFlight = (async () => {
    const prefs = getGmailSyncPrefs(userId);
    let token = getCachedGmailToken(userId);

    if (!token) {
      if (!interactive) {
        return { items: [], addedCount: 0, skippedDuplicates: 0, needsAuth: true };
      }
      token = await requestGmailAccess(userId, userEmail);
    }

    let rawMessages = [];
    try {
      rawMessages = await fetchRecentBankGmailMessages(token, { daysBack: prefs.daysBack });
    } catch (err) {
      if (err?.code === 401) {
        clearAllGmailTokens();
        if (interactive) {
          token = await requestGmailAccess(userId, userEmail);
          rawMessages = await fetchRecentBankGmailMessages(token, { daysBack: prefs.daysBack });
        } else {
          return { items: [], addedCount: 0, skippedDuplicates: 0, needsAuth: true };
        }
      } else {
        throw err;
      }
    }

    const items = parseSmsBatch(rawMessages, existingTransactions, userId);
    const freshItems = items.filter((i) => !i.alreadyAdded && Number(i.amount) > 0);
    const skippedDuplicates = items.length - freshItems.length;

    saveGmailSyncPrefs({ enabled: true, lastSyncedAt: new Date().toISOString() }, userId);

    if (autoLogIfEnabled && prefs.mode === 'auto_log' && onSaveTransaction && freshItems.length > 0) {
      let addedCount = 0;
      const importedPrints = [];
      for (const item of freshItems) {
        await onSaveTransaction({
          amount: Number(item.amount),
          description: (item.description || item.category || 'Gmail Alert Expense').trim(),
          category: item.category || 'Miscellaneous',
          payment_mode: item.payment_mode || 'UPI',
          date: item.date || new Date().toISOString().slice(0, 10),
          type: item.type || 'expense',
          is_refund: Boolean(item.is_refund),
          skipCelebration: true,
          notes: 'Auto-added from Gmail Bank Alert'
        });
        addedCount += 1;
        importedPrints.push(item.fingerprint);
      }
      markSmsBatchImported(importedPrints, userId);
      return { items, addedCount, skippedDuplicates };
    }

    return { items, addedCount: 0, skippedDuplicates };
  })().finally(() => {
    gmailSyncInFlight = null;
  });

  return gmailSyncInFlight;
}

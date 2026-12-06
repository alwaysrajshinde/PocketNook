/**
 * Voice Expense Entry Service
 *
 * Uses Android's built-in RecognizerIntent via VoiceInputPlugin on native Android
 * and Web Speech API (SpeechRecognition / webkitSpeechRecognition) on browsers.
 * Never invents missing values; parses spoken text into reviewable fields.
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { parseSmsNotification } from './smsParserService.js';
import { suggestCategory, extractPaymentMode, extractAmount } from './shareExtractionService.js';

const NativeVoiceInput = registerPlugin('VoiceInput');

export function isVoiceInputSupported() {
  if (typeof window === 'undefined') return false;
  if (Capacitor.isNativePlatform()) {
    return true;
  }
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listenForExpenseSpeech({ language = 'en-IN' } = {}) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Voice input unavailable'));
  }

  if (Capacitor.isNativePlatform()) {
    return NativeVoiceInput.listen({
      language,
      prompt: 'Speak expense (e.g. Spent 120 rupees on petrol today)'
    }).then((res) => res?.transcript || '');
  }

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    return Promise.reject(new Error('Speech recognition is not supported in this browser.'));
  }

  return new Promise((resolve, reject) => {
    try {
      const rec = new SpeechRec();
      rec.lang = language;
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      let settled = false;
      rec.onresult = (event) => {
        if (settled) return;
        settled = true;
        const transcript = event?.results?.[0]?.[0]?.transcript || '';
        resolve(transcript.trim());
      };
      rec.onerror = (event) => {
        if (settled) return;
        settled = true;
        reject(new Error(event?.error === 'not-allowed'
          ? 'Microphone permission denied. Please allow microphone access.'
          : 'Could not capture speech. Please try again.'));
      };
      rec.onend = () => {
        if (!settled) {
          settled = true;
          resolve('');
        }
      };
      rec.start();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Parses natural spoken expense phrases (English & Hinglish) without inventing missing values.
 */
export function parseSpokenExpense(transcript = '', availableCategories = []) {
  const raw = String(transcript || '').trim();
  if (!raw) {
    return { transcript: '', amount: null, description: null, category: null, paymentMode: null, date: null };
  }

  // Normalize Hinglish / spoken cues
  const normalized = raw
    .replace(/\b(?:rupaye|rupees|rs|inr)\b/gi, '₹')
    .replace(/\baaj\b/gi, 'today')
    .replace(/\bkal\b/gi, 'yesterday');

  const parsed = parseSmsNotification(normalized, { categories: availableCategories });
  const extractedAmt = extractAmount(normalized);
  const amount = parsed?.success && parsed.amount > 0
    ? parsed.amount
    : (extractedAmt !== null && extractedAmt > 0 ? extractedAmt : null);

  let date = null;
  if (/\byesterday\b/i.test(normalized)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    date = d.toISOString().slice(0, 10);
  } else if (/\btoday\b/i.test(normalized)) {
    date = new Date().toISOString().slice(0, 10);
  } else if (parsed?.date) {
    date = parsed.date;
  }

  const paymentMode = extractPaymentMode(normalized) || (parsed?.payment_mode || null);
  const rawDesc = parsed?.merchant && parsed.merchant !== 'Unknown'
    ? parsed.merchant
    : normalized
        .replace(/\b(?:spent|paid|logged|add|for|on|today|yesterday|via|using|with|by)\b/gi, ' ')
        .replace(/₹\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/g, ' ')
        .replace(/\b\d+(?:,\d{3})*(?:\.\d{1,2})?\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

  const description = rawDesc && rawDesc.length >= 2
    ? rawDesc.charAt(0).toUpperCase() + rawDesc.slice(1)
    : null;

  const category = suggestCategory(normalized, description, availableCategories) ||
    (parsed?.category && parsed.category !== 'Other' ? parsed.category : null);

  return {
    transcript: raw,
    amount,
    description,
    category,
    paymentMode,
    date
  };
}

export default {
  isVoiceInputSupported,
  listenForExpenseSpeech,
  parseSpokenExpense
};

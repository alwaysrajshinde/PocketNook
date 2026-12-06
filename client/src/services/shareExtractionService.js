/**
 * Share-to-Expense Extraction Layer
 *
 * Parses shared Indian UPI confirmation messages and on-device OCR text
 * from payment screenshots into structured expense review candidates.
 *
 * Rules:
 *  - Never invent missing values (return null for undetected fields).
 *  - Never treat account balances, cashback, refunds, incoming credits, or
 *    failed payments as ordinary expenses without flagging them clearly.
 *  - Never log raw shared text or sensitive transaction identifiers.
 */

const MAX_INPUT_CHARS = 6000;

const CATEGORY_RULES = [
  {
    category: 'Food & Dining',
    pattern: /\b(?:swiggy|zomato|eatsure|dominos|domino's|pizza|burger|kfc|mcdonald|starbucks|cafe|coffee|chai|tea|restaurant|bistro|bakery|biryani|dhaba|food|dining|dinner|lunch|breakfast|brunch|snack|snacks|meal|tiffin|kitchen|hotel|ice\s*cream|icecream|dessert|juice|shake|cake|pastry|sweet|sweets)\b/i
  },
  {
    category: 'Groceries',
    pattern: /\b(?:blinkit|zepto|instamart|bigbasket|dmart|d-mart|jiomart|grofers|kirana|supermarket|grocery|groceries|vegetables|fruits|dairy|milk|provisions)\b/i
  },
  {
    category: 'Transportation',
    pattern: /\b(?:uber|ola|rapido|metro|irctc|railway|redbus|indigo|air\s*india|vistara|petrol|diesel|fuel|hpcl|bpcl|iocl|indian\s*oil|shell|fastag|toll|parking|cab|auto)\b/i
  },
  {
    category: 'Shopping',
    pattern: /\b(?:amazon|flipkart|myntra|ajio|nykaa|meesho|tata\s*cliq|croma|reliance\s*digital|decathlon|ikea|zara|mall|store|mart|retail)\b/i
  },
  {
    category: 'Utilities',
    pattern: /\b(?:jio|airtel|vodafone|vi\b|bsnl|recharge|broadband|wifi|electricity|bescom|msedcl|tneb|tata\s*power|adani|gas|mahanagar|indane|bharat\s*gas|water\s*bill|dth|tataplay)\b/i
  },
  {
    category: 'Healthcare',
    pattern: /\b(?:apollo|medplus|pharmeasy|1mg|netmeds|pharmacy|chemist|medical|hospital|clinic|doctor|diagnostic|pathology|lab|health)\b/i
  },
  {
    category: 'Entertainment',
    pattern: /\b(?:bookmyshow|pvr|inox|netflix|spotify|prime\s*video|hotstar|disney|youtube|playstation|steam|cinema|movie)\b/i
  }
];

const MONTHS_MAP = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12'
};

function sanitizeInput(rawText) {
  if (!rawText || typeof rawText !== 'string') return '';
  return rawText.replace(/\u00A0/g, ' ').trim().slice(0, MAX_INPUT_CHARS);
}

function parseAmountNumber(token) {
  if (!token) return null;
  const cleaned = String(token).replace(/,/g, '').trim();
  const num = parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 10000000) return null;
  return Math.round(num * 100) / 100;
}

/**
 * Detects payment status so failed, refund, incoming, or balance-only messages
 * are never silently treated as ordinary expenses.
 */
export function detectPaymentStatus(text) {
  const lower = text.toLowerCase();

  const hasDebitAction = /\b(?:paid|debited|spent|sent\s+to|payment\s+(?:of|to|successful|completed)|you\s+paid|transfer\s+to|transferred)\b/i.test(lower);
  const hasFailed = /\b(?:payment\s+failed|transaction\s+failed|txn\s+failed|failed|declined|unsuccessful|timed\s*out|could\s+not\s+be\s+processed)\b/i.test(lower);
  if (hasFailed) {
    return {
      status: 'failed',
      isExpenseCandidate: false,
      statusWarning: 'This looks like a failed or declined payment. Please verify before saving as an expense.'
    };
  }

  const hasRefund = /\b(?:refund|refunded|cashback|reversal|reversed\s+to)\b/i.test(lower);
  if (hasRefund) {
    return {
      status: 'refund',
      isExpenseCandidate: false,
      statusWarning: 'This looks like a refund or cashback, not an ordinary expense.'
    };
  }

  const hasIncoming = /\b(?:credited\s+to|you\s+received|received\s+(?:from|₹|rs\.?|inr)|money\s+received|has\s+sent\s+you|deposited\s+in)\b/i.test(lower);
  if (hasIncoming && !hasDebitAction) {
    return {
      status: 'incoming',
      isExpenseCandidate: false,
      statusWarning: 'This looks like money received / incoming credit rather than an expense.'
    };
  }

  const hasBalanceKeyword = /\b(?:avl\.?\s*bal|available\s*balance|clear\s*bal|current\s*balance|a\/c\s*bal|balance\s*is)\b/i.test(lower);
  if (hasBalanceKeyword && !hasDebitAction) {
    return {
      status: 'balance_only',
      isExpenseCandidate: false,
      statusWarning: 'This appears to be an account balance notice rather than a payment.'
    };
  }

  if (hasDebitAction || /\b(?:completed|successful|upi\s+ref|utr)\b/i.test(lower)) {
    return { status: 'success', isExpenseCandidate: true, statusWarning: null };
  }

  return { status: 'unknown', isExpenseCandidate: true, statusWarning: null };
}

const PROMO_OR_NOISE_LINE = /(?:cashback|reward|scratch|win\s+up|upto|earn|offer|coupon|discount|avl\.?\s*bal|available\s*balance|clear\s*bal|current\s*balance|a\/c|acct|xx|\*{2,}|utr|rrn|upi\s*ref|ref\s*(?:no|id)|txn\s*id|transaction\s*id|order\s*id|upi\s*id|@|\+\s*91|\b20\d{2}\b|battery|%\s*$)/i;
const PREV_LINE_NOISE_LABEL = /(?:upi\s*transaction\s*id|google\s*transaction\s*id|phonepe\s*transaction\s*id|paytm\s*order\s*id|transaction\s*id|utr|rrn|ref(?:erence)?\s*(?:no|id)|upi\s*id|account|bank|from|mobile|phone|\+91)/i;
const PREV_LINE_PAYMENT_CUE = /(?:paid\s+to|sent\s+to|payment\s+(?:to|successful|completed)|completed|paid\s+successfully|you\s+paid|money\s+sent)/i;

function normalizeOcrNumbers(str) {
  return String(str || '')
    .replace(/[–—−]/g, '-')
    .replace(/(\d),\s+(\d{2,3})/g, '$1,$2')
    .replace(/(\d)\s*\.\s*(\d{1,2})\b/g, '$1.$2');
}

function mergePassIntoBands(lines, passNum) {
  if (!lines.length) return [];
  const byTop = [...lines].sort((a, b) => (a.top || 0) - (b.top || 0));
  const bands = [];
  for (const line of byTop) {
    const lastBand = bands[bands.length - 1];
    const ref = lastBand?.[0];
    const tolerance = Math.max(ref?.height || 0, line.height || 0, 12) * 0.65;
    if (lastBand && Math.abs((line.top || 0) - (ref.top || 0)) <= tolerance) {
      lastBand.push(line);
    } else {
      bands.push([line]);
    }
  }
  return bands.map((band) => {
    band.sort((a, b) => (a.left || 0) - (b.left || 0));
    const deduped = [];
    for (const item of band) {
      const txt = item.text.trim();
      if (!deduped.some((d) => d.toLowerCase() === txt.toLowerCase())) {
        deduped.push(txt);
      }
    }
    return {
      text: deduped.join(' '),
      height: Math.max(...band.map((l) => Number(l.height) || 0)),
      top: Math.min(...band.map((l) => Number(l.top) || 0)),
      pass: passNum
    };
  });
}

function mergeSplitOcrLines(ocrLines) {
  if (!Array.isArray(ocrLines) || ocrLines.length === 0) return null;
  const valid = ocrLines.filter((l) => l && typeof l.text === 'string' && l.text.trim());
  const pass1 = valid.filter((l) => l.pass !== 2);
  const pass2 = valid.filter((l) => l.pass === 2);

  const bands1 = mergePassIntoBands(pass1, 1);
  const bands2 = mergePassIntoBands(pass2, 2);
  if (bands2.length === 0) return bands1;

  // Keep Pass 1 bands, and only append Pass 2 bands that are not exact duplicates
  // or ₹-misread-as-7 duplicates (e.g. Pass 1 "-3,500" vs Pass 2 "-73,500" at same top)
  const seenLower = new Set(bands1.map((b) => b.text.toLowerCase()));
  const filteredPass2 = bands2.filter((b2) => {
    const t2 = b2.text.trim();
    if (seenLower.has(t2.toLowerCase())) return false;
    const m7 = t2.match(/^[-+]?\s*7(\d[\d,.\s]*)$/);
    if (m7) {
      const stripped = m7[1].replace(/\s+/g, '');
      const hasCleanPass1 = bands1.some((b1) => (
        Math.abs(b1.top - b2.top) <= 35 &&
        b1.text.replace(/\s+/g, '').endsWith(stripped) &&
        !/7\d/.test(b1.text.replace(/\s+/g, ''))
      ));
      if (hasCleanPass1) return false;
    }
    return true;
  });

  return [...bands1, ...filteredPass2].sort((a, b) => (a.top || 0) - (b.top || 0));
}

function computeMedianHeight(lines) {
  const heights = lines.map((l) => l.height || 0).filter((h) => h > 0).sort((a, b) => a - b);
  if (heights.length === 0) return 0;
  return heights[Math.floor(heights.length / 2)];
}

/**
 * Scores and extracts transaction amount across GPay, PhonePe, Paytm, BHIM,
 * Amazon Pay, CRED, and bank alerts using OCR line geometry + text context.
 */
export function extractAmountDetails(text, ocrLines = null) {
  const mergedOcr = mergeSplitOcrLines(ocrLines);
  const structuredLines = mergedOcr && mergedOcr.length > 0
    ? mergedOcr
    : text.split(/\r?\n/).map((l) => ({ text: l.trim(), height: 0, top: 0 })).filter((l) => l.text);

  const totalLines = Math.max(1, structuredLines.length);
  const medianHeight = computeMedianHeight(structuredLines);
  const normalizedFullText = normalizeOcrNumbers(
    structuredLines.map((l) => l.text).join('\n')
  );
  const hasPaymentContext = /\b(?:paid|debited|spent|sent|transferred|completed|successful|upi|transaction|phonepe|google\s*pay|gpay|paytm|bhim|cred|amazon\s*pay|hdfc|sbi|icici|axis|kotak|idfc|indusind|bob|pnb|jupiter|fampay|super\.money)\b/i.test(normalizedFullText);

  const scored = [];
  const addCandidate = (val, score) => {
    if (val === null) return;
    const existing = scored.find((s) => Math.abs(s.val - val) < 0.01);
    if (existing) {
      existing.score = Math.max(existing.score, score);
    } else {
      scored.push({ val, score });
    }
  };

  structuredLines.forEach((lineObj, idx) => {
    // Strip balance clauses within the line so "INR 1,500 debited ... Avl Bal INR 24,000" keeps 1,500 and drops 24,000
    const rawLine = normalizeOcrNumbers(lineObj.text);
    const line = rawLine.replace(/(?:avl\.?\s*bal|available\s*balance|clear\s*bal|current\s*balance|balance\s*(?:is|:))[^.\n]*/gi, ' ').trim();
    if (!line) return;

    const prevLine = idx > 0 ? normalizeOcrNumbers(structuredLines[idx - 1].text) : '';
    const isLinePromoNoise = /(?:cashback|reward|scratch|win\s+up|upto|earn|offer|coupon|discount|battery|%\s*$)/i.test(line);
    const isPrevNoise = PREV_LINE_NOISE_LABEL.test(prevLine);
    const upperHalfBonus = idx / totalLines <= 0.65 ? 20 : 0;
    const paymentCueBonus = PREV_LINE_PAYMENT_CUE.test(prevLine) ? 35 : 0;
    const isHeroFont = medianHeight > 0 && lineObj.height >= medianHeight * 1.45;
    const heroBonus = isHeroFont && !isLinePromoNoise && !isPrevNoise ? 120 : 0;
    const passBonus = lineObj.pass === 2 ? 0 : 10;

    // Skip status-bar battery/time/signal numbers on the very first line unless hero font
    if (idx === 0 && !isHeroFont && /^\d{1,2}(?::\d{2})?$/.test(line)) return;

    // 1. Explicit action or currency symbol on this line (supports "-₹60", "-₹3,500", "Rs.450", "INR 1,500", "₹250", "500/-")
    const actionCurrRegex = /(?:paid(?:\s+amount)?|transfer\s+amount|txn\s+amount|debited(?:\s+(?:by|for|amount))?|spent|sent|transferred|amount(?:\s*\(?(?:₹|rs\.?|inr)\)?)?|total|[-+]?\s*(?:rs\.?|inr|₹|¥|€|£))\s*[:=\-]?\s*(?:₹|rs\.?|inr|¥|€|£)?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?:\s*\/\-|\b)/gi;
    let m;
    while ((m = actionCurrRegex.exec(line)) !== null) {
      const raw = m[0];
      const numStr = m[1];
      if (!/\.\d/.test(numStr) && numStr.replace(/,/g, '').length >= 8) continue;
      // Check local window around match for promo/ref/account noise
      const hasCurr = /(?:₹|rs\.?|inr|¥|€|£)/i.test(raw);
      const localBefore = line.slice(Math.max(0, m.index - 18), m.index);
      const isStrictIdPrev = /(?:upi\s*transaction\s*id|google\s*transaction\s*id|phonepe\s*transaction\s*id|paytm\s*order\s*id|transaction\s*id|utr|rrn|ref(?:erence)?\s*(?:no|id)|upi\s*id|mobile|phone|\+91)/i.test(prevLine);
      const isLocalNoise = isLinePromoNoise || (hasCurr ? isStrictIdPrev : isPrevNoise) || /(?:utr|rrn|ref\s*(?:no|id)|txn\s*id|order\s*id)\s*[:.#\- ]*$/i.test(localBefore);
      const basePenalty = isLocalNoise ? -150 : 0;
      if (/(?:₹|rs\.?|inr|¥|€|£|paid|debited|spent|sent|transferred|amount|total)/i.test(raw)) {
        const val = parseAmountNumber(numStr);
        addCandidate(val, (hasCurr ? 65 : 40) + upperHalfBonus + paymentCueBonus + heroBonus + passBonus + basePenalty);
      }
    }

    // 2. Standalone amount line (handles OCR dropping or misreading '₹' as R/¥/?/F/t/€/£/% and trailing checkmarks)
    const hasExplicitCurrOnLine = /(?:₹|rs\.?|inr|¥|€|£)/i.test(line);
    const isStrictIdPrevLine = /(?:upi\s*transaction\s*id|google\s*transaction\s*id|phonepe\s*transaction\s*id|paytm\s*order\s*id|transaction\s*id|utr|rrn|ref(?:erence)?\s*(?:no|id)|upi\s*id|mobile|phone|\+91)/i.test(prevLine);
    const isStandaloneNoise = isLinePromoNoise || (hasExplicitCurrOnLine ? isStrictIdPrevLine : isPrevNoise) || PROMO_OR_NOISE_LINE.test(line);
    if ((hasPaymentContext || isHeroFont) && !isStandaloneNoise && !/\b(?:am|pm)\b/i.test(line)) {
      const standalone = line.match(/^[-+]?\s*(?:[₹¥?Ft€£%]|r(?=\d))?\s*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{1,6}(?:\.\d{1,2})?)\s*[₹¥?€£✓✔☑v]?$/i);
      if (standalone && standalone[1]) {
        const val = parseAmountNumber(standalone[1]);
        const hasDecimal = /\.\d/.test(standalone[1]);
        const looksLikeYear = !hasDecimal && val >= 2015 && val <= 2035;
        const looksLikePhoneHalf = !hasDecimal && /^\d{5}$/.test(standalone[1]) && /\+?\s*91|\b[6-9]\d{4}\b/.test(prevLine);
        if (val !== null && !looksLikeYear && !looksLikePhoneHalf && (hasDecimal || val < 200000)) {
          addCandidate(val, 45 + upperHalfBonus + paymentCueBonus + heroBonus + passBonus);
        }
      }
    }
  });

  const valid = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  return {
    amount: valid.length > 0 ? valid[0].val : null,
    candidates: valid.length > 0 ? [valid[0].val] : []
  };
}

export function extractAmount(text, ocrLines = null) {
  return extractAmountDetails(text, ocrLines).amount;
}

/**
 * Extracts transaction reference / UTR / UPI Ref ID when present.
 */
export function extractReferenceId(text) {
  const patterns = [
    /(?:upi\s*ref(?:erence)?(?:\s*(?:no|id|number))?|utr(?:\s*(?:no|id|number))?|rrn)\s*[:.#\- ]*\s*([A-Z0-9]{8,42})\b/i,
    /(?:google\s*pay\s*transaction\s*id|phonepe\s*transaction\s*id|paytm\s*order\s*id|kotak\s*txn\s*id|transaction\s*id|txn\s*id|order\s*id|ref(?:erence)?\s*(?:no|id))\s*[:.#\- ]*\s*([A-Z0-9]{8,42})\b/i
  ];

  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const ref = m[1].trim();
      // Must contain at least one digit so plain English words aren't captured
      if (/\d/.test(ref)) return ref;
    }
  }
  return null;
}

/**
 * Extracts merchant / recipient name without inventing placeholders.
 */
export function extractMerchant(text) {
  const patterns = [
    /(?:paid\s+to|sent\s+to|transfer(?:red)?\s+to|payment\s+to|money\s+sent\s+to|to\s+vpa\s+[a-z0-9._-]+@[a-z]+\s+\(?|\bto\s*[:\-]?)\s*(?:\n\s*)?([A-Za-z0-9&'.,\- ]{2,45}?)(?=\s+(?:on|via|using|from|upi|ref|utr|txn|for|at|₹|rs\.?|inr|\d{1,2}[:/\-]\d{1,2})|\n|$)/i,
    /\bUPI\/(?:DR|P2M|P2A)\/[0-9A-Za-z]+\/([A-Za-z0-9 &'.\-]{2,40}?)(?:\/|\s|$)/i,
    /\bUPI\/([A-Za-z][A-Za-z0-9 .'-]{2,35}?)\s*\/[A-Z]{4}\/\d+/i,
    /(?:spent\s+(?:on\s+[^@]+?\s+)?at|debited\s+(?:for|at)|beneficiary|merchant|payee)\s*[:\-]?\s*([A-Za-z0-9&'.,\- ]{2,45}?)(?=\s+(?:on|via|using|upi|ref|utr|₹|rs\.?|inr)|\n|$)/i
  ];

  for (const regex of patterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const cleaned = m[1]
        .replace(/\b(?:completed|successful|verified|banking\s+name)\b/gi, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 2 && !/^(?:your|the|upi|bank|account|a\/c|from|kotak|phonepe|paytm|gpay)$/i.test(cleaned)) {
        return cleaned;
      }
    }
  }

  // VPA fallback (e.g. swiggy@axisbank -> Swiggy)
  const vpaMatch = text.match(/\b([a-zA-Z0-9._-]{2,30})@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|icici|hdfcbank|sbi|axisbank)\b/i);
  if (vpaMatch && vpaMatch[1]) {
    const handle = vpaMatch[1].replace(/[._-]+/g, ' ').trim();
    if (handle.length >= 2 && !/^\d+$/.test(handle)) {
      return handle.charAt(0).toUpperCase() + handle.slice(1);
    }
  }

  return null;
}

/**
 * Extracts date (YYYY-MM-DD) and optional time (HH:MM) when present.
 */
export function extractDateTime(text) {
  let date = null;
  let time = null;

  // YYYY-MM-DD
  const ymd = text.match(/\b(20\d{2})[/\-](0?[1-9]|1[012])[/\-](0?[1-9]|[12]\d|3[01])\b/);
  if (ymd) {
    date = `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY (or 2-digit year DD-MM-YY)
  if (!date) {
    const dmy = text.match(/\b(0?[1-9]|[12]\d|3[01])[/\-.](0?[1-9]|1[012])[/\-.](\d{2,4})\b/);
    if (dmy) {
      const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
      date = `${year}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
  }

  // DD MMM YYYY (e.g. "04 Dec 2026" or "4 Dec, 2026")
  if (!date) {
    const dMonY = text.match(/\b(0?[1-9]|[12]\d|3[01])\s+([A-Za-z]{3,9})[,\s]+(20\d{2})\b/);
    if (dMonY) {
      const mon = MONTHS_MAP[dMonY[2].toLowerCase()];
      if (mon) {
        date = `${dMonY[3]}-${mon}-${String(dMonY[1]).padStart(2, '0')}`;
      }
    }
  }

  // Time (e.g. "10:45 PM" or "22:45")
  const timeMatch = text.match(/\b(0?\d|1\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\s*(am|pm)?\b/i);
  if (timeMatch) {
    let hr = parseInt(timeMatch[1], 10);
    const min = timeMatch[2];
    const meridiem = (timeMatch[3] || '').toLowerCase();
    if (meridiem === 'pm' && hr < 12) hr += 12;
    if (meridiem === 'am' && hr === 12) hr = 0;
    time = `${String(hr).padStart(2, '0')}:${min}`;
  }

  return { date, time };
}

/**
 * Extracts PocketNook payment mode when detectable.
 */
export function extractPaymentMode(text) {
  const lower = text.toLowerCase();
  if (/\b(?:upi|gpay|google\s*pay|phonepe|paytm|bhim|amazon\s*pay|cred|vpa|utr)\b/i.test(lower) || /@(?:ok|ybl|ibl|axl|paytm|upi)/i.test(lower)) {
    return 'UPI';
  }
  if (/\b(?:credit\s*card|debit\s*card|bank\s*card|visa|mastercard|rupay)\b|\bcard\s*(?:ending|xx|\*+)/i.test(lower)) {
    return 'Card';
  }
  if (/\b(?:net\s*banking|netbanking|neft|imps|rtgs)\b/i.test(lower)) {
    return 'Net Banking';
  }
  if (/\bcash\b/i.test(lower)) {
    return 'Cash';
  }
  return null;
}

/**
 * Extracts user-entered payment note / remarks when present in UPI confirmations.
 */
export function extractNote(text) {
  const labeledPatterns = [
    /(?:^|\n)\s*(?:payment\s*remarks?|remarks?|note|message|comment|description|paid\s*for|for)\s*[:\-]\s*([^\n]{2,120})/i
  ];

  for (const regex of labeledPatterns) {
    const m = text.match(regex);
    if (m && m[1]) {
      const cleaned = m[1].replace(/^["']|["']$/g, '').trim();
      if (cleaned.length >= 2 && !/^(?:add\s+a\s+note|none|na|n\/a|upi|payment)$/i.test(cleaned)) {
        return cleaned;
      }
    }
  }

  // Quoted note line (common in GPay/Paytm payment confirmation bubbles)
  const quoted = text.match(/(?:^|\n)\s*["“]([^"”\n]{2,100})["”]\s*(?:\n|$)/);
  if (quoted && quoted[1]) {
    const cleaned = quoted[1].trim();
    if (cleaned.length >= 2) return cleaned;
  }

  return null;
}

/**
 * Suggests a category matching the user's configured categories if possible.
 */
export function suggestCategory(text, merchant, availableCategories = [], note = '') {
  const searchSpace = `${merchant || ''} ${note || ''} ${text || ''}`;
  let matchedName = null;

  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(searchSpace)) {
      matchedName = rule.category;
      break;
    }
  }

  if (!matchedName) return null;

  if (Array.isArray(availableCategories) && availableCategories.length > 0) {
    const exact = availableCategories.find((c) => c.name?.toLowerCase() === matchedName.toLowerCase());
    if (exact) return exact.name;
    const partial = availableCategories.find((c) => (
      c.name?.toLowerCase().includes(matchedName.split(' ')[0].toLowerCase()) ||
      matchedName.toLowerCase().includes(c.name?.toLowerCase())
    ));
    if (partial) return partial.name;
  }

  return matchedName;
}

/**
 * Main extraction entry point for both shared text and screenshot OCR text.
 * Never fabricates missing fields.
 */
export function extractSharedExpense(payload = {}, availableCategories = []) {
  const sourceType = payload.type === 'image' ? 'image' : 'text';
  const mergedOcrLines = mergeSplitOcrLines(payload.ocrLines || null);
  const ocrLinesText = Array.isArray(mergedOcrLines) && mergedOcrLines.length > 0
    ? mergedOcrLines.map((l) => l.text).filter(Boolean).join('\n')
    : '';
  const combinedImageText = [payload.text, ocrLinesText || payload.ocrText].filter(Boolean).join('\n');
  const rawText = sanitizeInput(sourceType === 'image' ? combinedImageText : (payload.text || ''));

  if (!rawText) {
    return {
      sourceType,
      hasContent: false,
      amount: null,
      amountCandidates: [],
      merchant: null,
      note: null,
      date: null,
      time: null,
      paymentMode: null,
      referenceId: null,
      suggestedCategory: null,
      status: 'unknown',
      isExpenseCandidate: true,
      statusWarning: sourceType === 'image'
        ? 'No readable text could be extracted from this image. Please enter the details manually.'
        : 'Shared text was empty. Please enter the expense details manually.',
      detectedFields: {
        amount: false,
        merchant: false,
        note: false,
        date: false,
        paymentMode: false,
        referenceId: false,
        category: false
      },
      rawPreview: ''
    };
  }

  const { status, isExpenseCandidate, statusWarning } = detectPaymentStatus(rawText);
  const { amount, candidates: amountCandidates } = extractAmountDetails(rawText, payload.ocrLines || null);
  const merchant = extractMerchant(rawText);
  const note = extractNote(rawText);
  const { date, time } = extractDateTime(rawText);
  const paymentMode = extractPaymentMode(rawText);
  const referenceId = extractReferenceId(rawText);
  const suggestedCategory = suggestCategory(rawText, merchant, availableCategories, note);

  return {
    sourceType,
    hasContent: true,
    amount,
    amountCandidates,
    merchant,
    note,
    date,
    time,
    paymentMode,
    referenceId,
    suggestedCategory,
    status,
    isExpenseCandidate,
    statusWarning,
    detectedFields: {
      amount: amount !== null,
      merchant: Boolean(merchant),
      note: Boolean(note),
      date: Boolean(date),
      paymentMode: Boolean(paymentMode),
      referenceId: Boolean(referenceId),
      category: Boolean(suggestedCategory)
    },
    rawPreview: rawText.slice(0, 600)
  };
}

export default {
  extractSharedExpense,
  detectPaymentStatus,
  extractAmount,
  extractAmountDetails,
  extractNote,
  extractReferenceId,
  extractMerchant,
  extractDateTime,
  extractPaymentMode,
  suggestCategory
};

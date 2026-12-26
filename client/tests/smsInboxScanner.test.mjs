import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFinancialTransactionSms,
  splitPastedSmsBatch,
  buildHashedSmsFingerprint
} from '../src/utils/smsBatchFilter.js';

test('SMS Scanner: filters out OTPs, failed alerts, and promos while keeping bank/UPI debits', () => {
  assert.equal(isFinancialTransactionSms('Your OTP for HDFC Bank txn is 482910. Do not share with anyone.'), false);
  assert.equal(isFinancialTransactionSms('Your UPI payment of Rs.450.00 to ZOMATO has failed.'), false);
  assert.equal(isFinancialTransactionSms('Congratulations! Claim your pre-approved personal loan now!'), false);

  assert.equal(
    isFinancialTransactionSms('Alert: Rs.450.00 debited from HDFC Bank A/c **1234 on 26-DEC-26 to ZOMATO.'),
    true
  );
  assert.equal(
    isFinancialTransactionSms('Rs.185.00 spent on ICICI Credit Card XX8812 at BLINKIT on 26-DEC-26.'),
    true
  );
});

test('SMS Scanner: splits pasted multi-SMS batch into individual messages', () => {
  const raw = `Alert: Rs.450.00 debited from HDFC Bank A/c **1234 to ZOMATO

Rs.185.00 spent on ICICI Credit Card XX8812 at BLINKIT`;
  const parts = splitPastedSmsBatch(raw);
  assert.equal(parts.length, 2);
  assert.match(parts[0].body, /ZOMATO/);
  assert.match(parts[1].body, /BLINKIT/);
});

test('SMS Scanner Security: fingerprint is deterministic one-way hash with zero plaintext leakage', () => {
  const msg = {
    id: '991',
    body: 'Alert: Rs.450.00 debited from HDFC Bank A/c **9876 on 26-DEC-26 to ZOMATO.',
    dateMs: 1798300000000
  };
  const parsed = { amount: 450, date: '2026-12-26' };

  const fp1 = buildHashedSmsFingerprint(msg, parsed);
  const fp2 = buildHashedSmsFingerprint(msg, parsed);

  assert.equal(fp1, fp2);
  assert.match(fp1, /^h_[0-9a-f]{32}$/);
  assert.equal(fp1.includes('zomato'), false);
  assert.equal(fp1.includes('9876'), false);
  assert.equal(fp1.includes('hdfc'), false);
});

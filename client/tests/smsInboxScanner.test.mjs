import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isFinancialTransactionSms,
  splitPastedSmsBatch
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

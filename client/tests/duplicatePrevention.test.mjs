import test from 'node:test';
import assert from 'node:assert/strict';
import { runDeduplicatedCreate } from '../src/utils/txDedup.js';

test('Duplicate Prevention: concurrent and rapid-fire creates execute only once', async () => {
  let execCount = 0;
  const executor = async () => {
    execCount += 1;
    await new Promise((r) => setTimeout(r, 25));
    return { id: `TX-${execCount}`, amount: 250 };
  };

  const payload = {
    amount: 250,
    category: 'Food',
    date: '2026-12-13',
    description: 'Lunch Thali',
    payment_mode: 'UPI',
    type: 'expense',
    is_refund: false,
    is_transfer: false
  };

  // Concurrent double-tap / double-submit
  const [tx1, tx2, tx3] = await Promise.all([
    runDeduplicatedCreate('user-1', payload, executor),
    runDeduplicatedCreate('user-1', payload, executor),
    runDeduplicatedCreate('user-1', payload, executor)
  ]);

  assert.equal(execCount, 1);
  assert.equal(tx1.id, tx2.id);
  assert.equal(tx2.id, tx3.id);

  // Rapid subsequent call within dedup window
  const tx4 = await runDeduplicatedCreate('user-1', payload, executor);
  assert.equal(execCount, 1);
  assert.equal(tx4.id, tx1.id);

  // Distinct amount creates a separate entry immediately
  const txOther = await runDeduplicatedCreate('user-1', { ...payload, amount: 300 }, executor);
  assert.equal(execCount, 2);
  assert.notEqual(txOther.id, tx1.id);
});

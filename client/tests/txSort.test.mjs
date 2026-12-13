import test from 'node:test';
import assert from 'node:assert/strict';
import { compareTransactionsNewestFirst } from '../src/utils/txSort.js';

test('Transaction Sort: latest transaction on same date appears first', () => {
  const olderSameDay = {
    id: 'TX-1765600000000-111',
    date: '2026-12-13',
    description: 'Morning Chai',
    created_at: '2026-12-13T08:00:00.000Z'
  };
  const newerSameDay = {
    id: 'TX-1765650000000-222',
    date: '2026-12-13',
    description: 'Night Dinner',
    created_at: '2026-12-13T21:00:00.000Z'
  };
  const previousDay = {
    id: 'TX-1765590000000-333',
    date: '2026-12-12',
    description: 'Yesterday Grocery',
    created_at: '2026-12-12T18:00:00.000Z'
  };

  const sorted = [previousDay, olderSameDay, newerSameDay].sort(compareTransactionsNewestFirst);
  assert.deepEqual(
    sorted.map((t) => t.id),
    [newerSameDay.id, olderSameDay.id, previousDay.id]
  );
});

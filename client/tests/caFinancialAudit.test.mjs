import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTodayDateStr,
  computeDashboardFromTransactions,
  computeReportsFromTransactions,
  computeYearlyReportFromTransactions
} from '../src/services/sheetsBackend.js';

test('CA Audit: Overview, Reports, and Yearly reconcile on partial & full refunds', () => {
  const txs = [
    { id: '1', date: '2026-12-05', month_key: '2026-12', category: 'Food', payment_mode: 'UPI', amount: 1000, type: 'expense', is_refund: false },
    { id: '2', date: '2026-12-06', month_key: '2026-12', category: 'Food', payment_mode: 'UPI', amount: -400, type: 'expense', is_refund: true },
    { id: '3', date: '2026-12-07', month_key: '2026-12', category: 'Shopping', payment_mode: 'Credit Card', amount: 1500, type: 'expense', is_refund: false },
    { id: '4', date: '2026-12-08', month_key: '2026-12', category: 'Shopping', payment_mode: 'Credit Card', amount: 1500, type: 'expense', is_refund: true }
  ];

  const dash = computeDashboardFromTransactions(txs, '2026-12', 10000);
  const rep = computeReportsFromTransactions(txs, '2026-12', 10000);
  const yr = computeYearlyReportFromTransactions(txs, '2026');

  assert.equal(dash.total_spent, 600);
  assert.equal(rep.total_spent, 600);
  assert.equal(yr.total_spent, 600);
  assert.equal(rep.total_income, 0);
  assert.equal(dash.remaining_budget, 9400);

  const foodCat = rep.category_breakdown.find((c) => c.category === 'Food');
  assert.equal(foodCat?.total, 600);
  const shoppingCat = rep.category_breakdown.find((c) => c.category === 'Shopping');
  assert.equal(shoppingCat?.total, 0);

  const upiPm = rep.payment_breakdown.find((p) => p.payment_mode === 'UPI');
  assert.equal(upiPm?.total, 600);
});

test('CA Audit: Pure income and internal transfers never inflate spending or 6-month trend', () => {
  const txs = [
    { id: 'inc1', date: '2026-12-01', month_key: '2026-12', category: 'Salary', payment_mode: 'Net Banking', amount: 60000, type: 'income', is_refund: false },
    { id: 'tr1', date: '2026-12-02', month_key: '2026-12', category: 'Transfer', payment_mode: 'Bank', amount: 10000, type: 'transfer', is_transfer: true },
    { id: 'exp1', date: '2026-12-03', month_key: '2026-12', category: 'Groceries', payment_mode: 'UPI', amount: 15000, type: 'expense' }
  ];

  const dash = computeDashboardFromTransactions(txs, '2026-12', 20000);
  const rep = computeReportsFromTransactions(txs, '2026-12', 20000);
  const yr = computeYearlyReportFromTransactions(txs, '2026');

  assert.equal(dash.total_spent, 15000);
  assert.equal(rep.total_spent, 15000);
  assert.equal(rep.total_income, 60000);
  assert.equal(rep.net_balance, 45000);
  assert.equal(rep.savings_rate, 75);
  assert.equal(yr.total_spent, 15000);
  assert.equal(yr.total_income, 60000);
  assert.equal(yr.net_savings, 45000);

  const decTrend = rep.monthly_trend.find((m) => m.month_key === '2026-12');
  assert.equal(decTrend?.total, 15000);
});

test('CA Audit: getTodayDateStr uses local calendar date', () => {
  const lateNightLocal = new Date(2026, 11, 12, 0, 15, 0); // 12:15 AM local
  assert.equal(getTodayDateStr(lateNightLocal), '2026-12-12');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comparePreviousMonth, generateInsights } from '../src/utils/calculations.js';

test('month comparison uses the immediately preceding calendar month across a year boundary', () => {
  const january = { year: 2026, month: 1, income: 120, expenses: 70, balance: 50 };
  const november = { year: 2025, month: 11, total_income: 800, total_expense: 400 };
  const december = { year: 2025, month: 12, total_income: 100, total_expense: 120 };

  assert.deepEqual(comparePreviousMonth(january, [november, december]), {
    label: 'Dec 2025',
    hasPrevious: true,
    metrics: [
      { label: 'Income', current: 120, previous: 100 },
      { label: 'Expenses', current: 70, previous: 120 },
      { label: 'Net balance', current: 50, previous: -20 }
    ]
  });
  assert.equal(comparePreviousMonth(january, [november]).hasPrevious, false);
  assert.equal(comparePreviousMonth({ ...january, month: 2 }, []).label, 'Jan 2026');
});

test('historical patterns do not report a deficit at break-even or a spending peak without spending', () => {
  assert.deepEqual(generateInsights({ total_income: 100, total_expense: 100, net_balance: 0 }), []);
  assert.equal(generateInsights({ total_income: 100, total_expense: 120 })[0].id, 'savings-deficit');
  assert.equal(generateInsights({ total_income: 0, total_expense: 120 })[0].id, 'savings-deficit');

  const july = { year: 2026, month: 7, total_income: 100, total_expense: 0 };
  const august = { ...july, month: 8, total_expense: 50 };
  assert.equal(generateInsights({}, [], [july]).some(({ id }) => id === 'peak-month'), false);
  assert.equal(generateInsights({}, [], [july, august]).find(({ id }) => id === 'peak-month').metric, 'Aug 2026');
});

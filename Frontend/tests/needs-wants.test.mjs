import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeNeedsVsWants } from '../src/utils/needsWants.js';

test('spending shares describe recorded expenses and rent stays an essential', () => {
  const result = analyzeNeedsVsWants([
    { transaction_type: 'Expense', category: 'Rent', amount: 16000 },
    { transaction_type: 'Expense', category: 'Entertainment', amount: 4000 }
  ], 50000);

  assert.equal(result.totalNeeds, 16000);
  assert.equal(result.totalWants, 4000);
  assert.equal(result.needsPercent, 80);
  assert.equal(result.wantsPercent, 20);
  assert.equal(result.needsByCategory[0].category, 'Rent');
  assert.ok(result.insights.every(({ description }) => !description.includes('guideline')));
});

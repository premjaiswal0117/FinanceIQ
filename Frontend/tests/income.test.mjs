import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeIncome } from '../src/utils/income.js';

test('income totals, category shares and transaction rows use the same income records', () => {
  const salary = { transaction_type: 'Income', category: 'Salary', amount: 800 };
  const freelance = { transaction_type: 'income', category: 'Freelance', amount: '100' };
  const secondFreelance = { transaction_type: 'Income', category: ' Freelance ', amount: -50 };
  const uncategorized = { transaction_type: 'Income', category: '', amount: 50 };
  const expense = { transaction_type: 'Expense', category: 'Salary', amount: 200 };

  assert.deepEqual(summarizeIncome([salary, freelance, expense, secondFreelance, uncategorized]), {
    incomeTransactions: [salary, freelance, secondFreelance, uncategorized],
    total: 1000,
    sources: [
      { name: 'Salary', amount: 800, share: 0.8 },
      { name: 'Freelance', amount: 150, share: 0.15 },
      { name: 'Uncategorized', amount: 50, share: 0.05 }
    ]
  });

  assert.deepEqual(summarizeIncome([expense]), { incomeTransactions: [], total: 0, sources: [] });
  assert.equal(summarizeIncome([{ ...salary, amount: 0 }]).sources[0].share, 0);
});

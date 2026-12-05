import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyzeFinancialCapacity } from '../src/utils/goalPlanner.js';

test('goal estimates protect spending, an emergency buffer, and existing commitments', () => {
  const expenses = [
    ['Rent', 900],
    ['Groceries', 400],
    ['Entertainment', 120],
    ['Entertainment', 80],
    ['Travel', 100]
  ].map(([category, amount]) => ({ transaction_type: 'Expense', category, amount }));

  const capacity = analyzeFinancialCapacity({
    monthly: [{ total_income: 3000, total_expense: 800 }, { total_income: 3000, total_expense: 800 }],
    transactions: [...expenses, { transaction_type: 'Income', category: 'Travel', amount: 5000 }],
    activeGoals: [{ current_required_monthly_saving: 250 }],
    emergencyBufferPercent: 10
  });

  assert.equal(capacity.essentialExpenses, 650);
  assert.equal(capacity.discretionarySpending, 150);
  assert.equal(capacity.emergencyBuffer, 300);
  assert.equal(capacity.existingGoalsCommittedMonthly, 250);
  assert.equal(capacity.freeMonthlySavingsCapacity, 1650);
});

test('the goal planner flags a lack of spending history', () => {
  const capacity = analyzeFinancialCapacity({});
  assert.equal(capacity.hasSufficientHistory, false);
});

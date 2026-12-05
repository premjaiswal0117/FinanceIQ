import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const readSource = (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8');
const source = await readSource('hooks/useFinanceData.js');
const app = await readSource('App.jsx');
const cards = await readSource('components/cards/KPIGrid.jsx');
const modal = await readSource('components/transactions/ImportCSVModal.jsx');
const ledger = await readSource('components/transactions/TransactionsPage.jsx');
assert.match(app, /onImportSuccess=\{refreshAfterTransaction\}/);
assert.match(modal, /await importTransactionsBulk\(parsedTransactions\)[\s\S]*await onImportSuccess\(\)/);
assert.match(app, /<KPIGrid\s+summary=\{monthSummary\}\s+monthLabel=\{currentMonthLabel\}/);
for (const label of ['Income', 'Expenses', 'Balance', 'Savings Rate']) {
  assert.ok(cards.includes('${monthLabel} ' + label));
}
assert.match(cards, /income > 0 \? formatPercentage\(savingsRate\) : '\u2014'/);
assert.match(cards, /No transactions recorded/);
assert.ok(app.includes('transactionActions={readOnly ? undefined : transactionActions}'));
assert.ok(ledger.includes('const transactions = isMonth ? monthTransactions : recentTransactions'));
assert.ok(app.includes('forecastMonthLabel(expensePrediction?.prediction_month)'));
assert.ok(app.includes('Recorded spending: {forecastHistoryLabel} vs {comparisonMonthLabel}'));

// Run the real hook with deterministic React state and mocked API requests.
const requests = [];
const failures = new Set();
const state = [];
let cursor = 0;
let initialLoad;
let months = [{ year: 2026, month: 9 }, { year: 2026, month: 8 }];
let pendingMonth;
const api = (name, response) => async (...args) => {
  requests.push([name, ...args]);
  if (failures.has(name)) throw new Error(`${name} unavailable`);
  return response(...args);
};
const summaryFor = (year, month) => {
  const [income, expenses, balance, savings_rate, transaction_count] = {
    8: [1000, 250, 750, 75, 2],
    11: [0, 0, 0, 0, 0]
  }[month] ?? [200, 300, -100, -50, 2];
  return { year, month, income, expenses, balance, savings_rate, transaction_count };
};
const hook = runInNewContext(
  source.slice(source.indexOf('const sections')).replace('export function', 'function') + '\nuseFinanceData;',
  {
    performance,
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (update) => {
        state[index] = typeof update === 'function' ? update(state[index]) : update;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      return state[index] ??= { current: initial };
    },
    useCallback: (fn) => fn,
    useEffect: (fn) => { initialLoad ??= fn; },
    getAvailableMonths: api('months', () => months),
    getMonthSummary: api('month', (_userId, year, month) => {
      if (pendingMonth && month === pendingMonth.month) return pendingMonth.promise;
      return summaryFor(year, month);
    }),
    getSummary: api('totals', () => ({})),
    getCategories: api('categories', (selected) => selected?.month === 10 ? [{ category: 'Food', total_spending: 1002 }] : []),
    getMonthly: api('trends', () => []),
    getRecentTransactions: api('recent', (_userId, _limit, selected, offset = 0) => ({
      data: selected?.month === 10 ? Array.from({ length: offset ? 2 : 1000 }, (_, index) => ({ id: index + offset })) : [],
      isLive: true
    })),
    getExpensePrediction: api('forecast', () => ({ status: 'success' })),
    getUnusualExpenses: api('anomalies', () => ({ status: 'insufficient_data' })),
    getHealth: api('health', () => ({ status: 'healthy' })),
    getDatabaseTest: api('database', () => ({ database: 'connected' })),
    createTransaction: api('create', () => ({}))
  }
);
const render = () => {
  cursor = 0;
  return hook({ user_id: 'test-user' });
};

assert.equal(render().refreshState, 'loading');
initialLoad();
await render().refetch(); // Reuses the initial request.
assert.equal(render().refreshState, 'success');
assert.equal(render().selectedMonth, 9);
assert.equal(requests.filter(([name]) => name === 'months').length, 1);
assert.deepEqual(requests.filter(([name]) => name === 'month'), [['month', 'test-user', 2026, 9]]);

requests.length = 0;
let resolveAugust;
pendingMonth = { month: 8, promise: new Promise((resolve) => { resolveAugust = resolve; }) };
const augustRequest = render().handleSelectMonth(2026, 8);
assert.equal(render().refreshState, 'refreshing');
assert.equal(render().monthSummary, null);
await render().handleSelectMonth(2026, 9);
resolveAugust(summaryFor(2026, 8));
await augustRequest;
assert.equal(render().monthSummary.month, 9);
assert.deepEqual(requests.map(([name]) => name), ['month', 'categories', 'recent', 'month', 'categories', 'recent']);
pendingMonth = null;
await render().handleSelectMonth(2026, 11);
assert.equal(render().monthSummary.transaction_count, 0);
assert.equal(render().monthSummary.balance, 0);
assert.equal(render().monthTransactionsAvailable, true);
assert.equal(render().monthTransactions.length, 0);
failures.add('month');
await render().handleSelectMonth(2026, 7);
assert.equal(render().monthSummary, null);
assert.equal(render().refreshState, 'partial');
failures.delete('month');
await render().handleSelectMonth(2026, 8);
const { income, expenses, balance, savings_rate } = render().monthSummary;
assert.deepEqual([income, expenses, balance, savings_rate], [1000, 250, 750, 75]);

requests.length = 0;
months = [{ year: 2026, month: 10 }, ...months];
await render().refreshAfterTransaction();
assert.equal(render().selectedMonth, 8);
assert.deepEqual(render().availableMonths, months);
assert.deepEqual(requests.map(([name]) => name).sort(),
  ['months', 'month', 'totals', 'categories', 'categories', 'trends', 'recent', 'recent', 'forecast', 'anomalies', 'health', 'database'].sort());

const lastComplete = render().lastUpdated;
failures.add('months');
failures.add('forecast');
await render().refreshAfterTransaction();
assert.equal(render().refreshState, 'partial');
assert.equal(render().lastUpdated, lastComplete);
assert.equal(render().selectedMonth, 8);
assert.match(render().error, /available months/);
assert.match(render().error, /expense forecast/);

for (const name of ['month', 'totals', 'categories', 'trends', 'recent', 'anomalies']) failures.add(name);
await render().refetch();
assert.equal(render().refreshState, 'failed');
assert.equal(render().lastUpdated, lastComplete);
assert.equal(render().isTransactionsLive, false);
assert.equal(render().monthTransactionsAvailable, false);

failures.clear();
months = [{ year: 2026, month: 10 }];
requests.length = 0;
await render().handleAddTransaction({ date: '2026-10-05' });
assert.equal(requests[0][0], 'create');
assert.equal(render().selectedMonth, 10);
assert.equal(render().monthTransactions.length, 1002);
assert.equal(render().monthTransactionsAvailable, true);
assert.equal(render().monthCategories[0].total_spending, 1002);
assert.equal(requests.filter(([name, , , selected]) => name === 'recent' && selected?.month === 10).length, 2);
assert.equal(render().refreshState, 'success');
assert.equal(render().error, null);
assert.notEqual(render().lastUpdated, lastComplete);
console.log('PASS: monthly KPI wiring, out-of-order month requests, complete import refresh, partial and failed refreshes, and manual-add recovery.');

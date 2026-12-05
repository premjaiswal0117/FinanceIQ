import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectStatement, parseStatement } from '../src/utils/statementCsv.js';

const { transactions, skipped } = parseStatement([
  'Date,Withdrawal (Debit),Deposit (Credit),Narration',
  '29/02/2024,125.50,,Coffee',
  '2025/03/01,,1000,Salary',
  '2025-02-29,10,,Invalid date',
  '2025-03-02,12oops,,Invalid amount',
  '2025-03-03,10,20,Ambiguous',
  '2025-03-04,,,Missing amount'
].join('\n'));
assert.deepEqual(transactions.map(({ date, transaction_type, amount }) => [date, transaction_type, amount]), [
  ['2024-02-29', 'Expense', 125.5],
  ['2025-03-01', 'Income', 1000]
]);
assert.equal(skipped, 4);
assert.throws(() => parseStatement('Date,Amount\n2025-01-01,"bad'), /unclosed/);
assert.throws(() => parseStatement('Date,Amount\n2025-01-01,100'), /no valid transactions/);

const signed = parseStatement('Date,Amount\n2025-01-01,100\n2025-01-02,-30');
assert.deepEqual(signed.transactions.map(({ transaction_type, amount }) => [transaction_type, amount]), [
  ['Income', 100], ['Expense', 30]
]);

const bankExport = 'Statement for current account\nBooking date;Memo;Money out;Money in;Currency\n' +
  '02/03/2025;"Cafe; downtown";1.234,56;;INR\n12-Mar-2025;Refund;;2,50;INR\n13-Mar-2025;Foreign;;12,00;USD';
const inspection = inspectStatement(bankExport);
assert.equal(inspection.delimiter, ';');
assert.equal(inspection.headerRow, 1);
const international = parseStatement(bankExport, { dateOrder: 'mdy', decimalMark: ',' });
assert.deepEqual(international.transactions.map(({ date, amount, notes }) => [date, amount, notes]), [
  ['2025-02-03', 1234.56, 'Cafe; downtown'], ['2025-03-12', 2.5, 'Refund']
]);
assert.equal(international.skipped, 1);

const ambiguous = 'Date,Type,Amount\n04/05/2026,Expense,100\n05/14/2026,Expense,100';
assert.throws(() => parseStatement(ambiguous), /ambiguous dates/);
assert.deepEqual(parseStatement(ambiguous, { dateOrder: 'mdy' }).transactions.map(({ date }) => date),
  ['2026-04-05', '2026-05-14']);
assert.equal(parseStatement('Date,Type,Amount\n04/05/2026,Expense,100', { dateOrder: 'dmy' }).transactions[0].date, '2026-05-04');
assert.equal(parseStatement('Date,Type,Amount\n05/05/2026,Expense,100').transactions[0].date, '2026-05-05');

const custom = 'Account report\nWhen\tMovement\tLabel\n2025-08-01\t120\tShop\n2025-08-02\t-20\tRefund';
const mapped = parseStatement(custom, {
  delimiter: '\t', headerRow: 1, mapping: { date: 0, amount: 1, description: 2 },
  amountConvention: 'debit-positive'
});
assert.deepEqual(mapped.transactions.map(({ transaction_type }) => transaction_type), ['Expense', 'Income']);
assert.throws(() => parseStatement(custom, { delimiter: '\t', headerRow: 1, mapping: { date: 0, amount: 0 } }), /different CSV column/);
assert.equal(parseStatement('Posted Date|Amount\n2025-01-01|100 CR\n2025-01-02|25 DR').transactions.length, 2);
assert.deepEqual(parseStatement('Date,Amount\n2025-01-01T23:30:00-05:00,10-\n31/01/25,40 CR').transactions
  .map(({ date, transaction_type }) => [date, transaction_type]), [
  ['2025-01-01', 'Expense'], ['2025-01-31', 'Income']
]);
assert.throws(() => parseStatement('Date,Amount\n2025-01-01,"1,25 CR"'), /no valid transactions/);

export async function checkDemoStatement(path) {
  const source = await readFile(path, 'utf8');
  const result = parseStatement(source);
  assert.equal(result.skipped, 0);
  assert.equal(result.transactions.length, 72);
  const months = new Map();
  for (const transaction of result.transactions) {
    assert.match(transaction.date, /^2025-\d{2}-\d{2}$/);
    const month = transaction.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  assert.equal(months.size, 12);
  assert.ok([...months.values()].every((count) => count === 6));
  return result.transactions.reduce((counts, row) => {
    counts[row.transaction_type] = (counts[row.transaction_type] ?? 0) + 1;
    return counts;
  }, {});
}

console.log('PASS: statement dates, debit and credit, signed amounts, and invalid rows');
if (globalThis.process?.env.FINANCEIQ_TEST_STATEMENT) {
  const counts = await checkDemoStatement(process.env.FINANCEIQ_TEST_STATEMENT);
  assert.deepEqual(counts, { Income: 12, Expense: 60 });
  console.log('PASS: exact demo statement, 72 transactions across 12 months');
}

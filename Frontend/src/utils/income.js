export function summarizeIncome(transactions) {
  const incomeTransactions = transactions.filter(
    ({ transaction_type }) => transaction_type?.toLowerCase() === 'income'
  );
  const amountsBySource = new Map();
  let total = 0;

  for (const transaction of incomeTransactions) {
    const amount = Math.abs(Number(transaction.amount));
    const source = transaction.category?.trim() || 'Uncategorized';
    amountsBySource.set(source, (amountsBySource.get(source) ?? 0) + amount);
    total += amount;
  }

  const sources = Array.from(amountsBySource, ([name, amount]) => ({
    name,
    amount,
    share: total > 0 ? amount / total : 0
  })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

  return { incomeTransactions, total, sources };
}

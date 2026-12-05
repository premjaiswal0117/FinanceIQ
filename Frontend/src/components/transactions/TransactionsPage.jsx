import React, { useState } from 'react';
import { MonthSelector } from '../common/MonthSelector';
import { TransactionTable } from './TransactionTable';
import { formatCurrency } from '../../utils/formatters';

export function TransactionsPage({
  monthLabel, monthPicker, monthSummary, monthTransactions, monthAvailable,
  recentTransactions, recentAvailable, loading, monthLoading,
  currency, searchQuery, onSearchChange, transactionActions
}) {
  const [view, setView] = useState('month');
  const isMonth = view === 'month';
  const isLoading = loading || (isMonth && monthLoading);
  const available = isMonth ? monthAvailable : recentAvailable;
  const transactions = isMonth ? monthTransactions : recentTransactions;

  return (
    <>
      <div className="glass-card period-toolbar transactions-toolbar">
        <div>
          <h1>Transactions</h1>
          <div className="transactions-view" role="group" aria-label="Transaction history range">
            <button type="button" aria-pressed={isMonth} onClick={() => setView('month')}>By month</button>
            <button type="button" aria-pressed={!isMonth} onClick={() => setView('recent')}>Recent history</button>
          </div>
        </div>
        {isMonth && <MonthSelector {...monthPicker} />}
      </div>

      {isMonth && !isLoading && available && monthSummary && (
        <dl className="glass-card transactions-month-totals" aria-label={`${monthLabel} totals before filters`}>
          <div><dt>Recorded transactions</dt><dd>{monthSummary.transaction_count}</dd></div>
          <div><dt>Income</dt><dd>{formatCurrency(monthSummary.income, currency)}</dd></div>
          <div><dt>Expenses</dt><dd>{formatCurrency(monthSummary.expenses, currency)}</dd></div>
          <div><dt>Net balance</dt><dd>{formatCurrency(monthSummary.balance, currency)}</dd></div>
        </dl>
      )}

      {isLoading || available ? (
        <TransactionTable
          key={view}
          {...transactionActions}
          transactions={transactions}
          currency={currency}
          loading={isLoading}
          isLive={!isLoading && available}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          showCategoryFilter
          title={isMonth ? `${monthLabel} Transactions` : 'Recent Transactions'}
          subtitle={isMonth ? 'Filter this month’s records by type, category or search.' : 'Browse up to your 1,000 most recent records.'}
        />
      ) : (
        <p role="status">Transactions are unavailable for this view. Refresh the dashboard to try again.</p>
      )}
    </>
  );
}

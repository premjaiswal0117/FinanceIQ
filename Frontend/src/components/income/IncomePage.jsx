import React, { useMemo } from 'react';
import { Layers, Receipt, TrendingUp } from 'lucide-react';
import { StatCard } from '../cards/StatCard';
import { StatCardSkeleton } from '../common/Skeleton';
import { MonthSelector } from '../common/MonthSelector';
import { TransactionTable } from '../transactions/TransactionTable';
import { formatCurrency, formatPercentage } from '../../utils/formatters';
import { summarizeIncome } from '../../utils/income';

export function IncomePage({
  monthLabel, monthPicker, transactions, available, loading, currency, searchQuery
}) {
  const { incomeTransactions, total, sources } = useMemo(
    () => summarizeIncome(transactions), [transactions]
  );

  return (
    <section className="income-page">
      <div className="glass-card period-toolbar income-toolbar">
        <div>
          <h1>Income Analytics</h1>
          <p>{monthLabel}</p>
        </div>
        <MonthSelector {...monthPicker} />
      </div>

      {loading ? (
        <div className="income-metrics" role="status" aria-label="Loading income">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : available ? (
        <>
          <div className="income-metrics">
            <StatCard title="Total income" value={formatCurrency(total, currency)} icon={TrendingUp} variant="income" />
            <StatCard title="Income transactions" value={incomeTransactions.length} icon={Receipt} variant="balance" />
            <StatCard title="Income categories" value={sources.length} icon={Layers} />
          </div>

          <section className="glass-card income-sources" aria-labelledby="income-sources-heading">
            <h2 id="income-sources-heading">Income by Category</h2>
            {sources.length ? (
              <ul>
                {sources.map(({ name, amount, share }) => (
                  <li key={name}>
                    <div className="income-source-label">
                      <strong>{name}</strong>
                      <span>{formatCurrency(amount, currency)} <small>{formatPercentage(share * 100)}</small></span>
                    </div>
                    <div className="income-source-track" aria-hidden="true">
                      <div style={{ width: `${share * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p>No income transactions were recorded for {monthLabel}.</p>}
          </section>

          <TransactionTable
            transactions={incomeTransactions}
            currency={currency}
            isLive={available}
            showTypeFilter={false}
            searchQuery={searchQuery}
            title={`${monthLabel} Income Transactions`}
            subtitle="Search and sort recorded earnings"
          />
        </>
      ) : (
        <p role="status">Income data is unavailable for this period. Refresh the dashboard to try again.</p>
      )}
    </section>
  );
}

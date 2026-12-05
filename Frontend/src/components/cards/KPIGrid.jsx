import React from 'react';
import { TrendingUp, TrendingDown, Wallet, PiggyBank } from 'lucide-react';
import { StatCard } from './StatCard';
import { StatCardSkeleton } from '../common/Skeleton';
import { formatCurrency, formatPercentage } from '../../utils/formatters';

export function KPIGrid({ summary, monthLabel, currency, loading }) {
  if (loading) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.25rem',
          marginBottom: '2rem'
        }}
      >
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
    );
  }

  if (!summary) return <p role="status">{monthLabel} summary is unavailable.</p>;

  const { income, expenses: expense, balance, savings_rate: savingsRate } = summary;
  const empty = summary.transaction_count === 0;

  const isBalancePositive = balance >= 0;
  const isHealthySavings = savingsRate >= 20;

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '1.25rem',
        marginBottom: '2rem'
      }}
    >
      {/* 1. This Month's Income */}
      <StatCard
        title={`${monthLabel} Income`}
        value={formatCurrency(income, currency)}
        icon={TrendingUp}
        variant="income"
        badgeText="Income"
        trendDirection="up"
        secondaryText={empty ? 'No transactions recorded' : 'Monthly income received'}
      />

      {/* 2. This Month's Expenses */}
      <StatCard
        title={`${monthLabel} Expenses`}
        value={formatCurrency(expense, currency)}
        icon={TrendingDown}
        variant="expense"
        badgeText="Expenses"
        trendDirection="down"
        secondaryText={income > 0 ? `${((expense / income) * 100).toFixed(0)}% of income` : 'No income recorded'}
      />

      {/* 3. This Month's Balance */}
      <StatCard
        title={`${monthLabel} Balance`}
        value={formatCurrency(balance, currency)}
        icon={Wallet}
        variant={isBalancePositive ? 'balance' : 'expense'}
        badgeText={balance === 0 ? 'Zero balance' : isBalancePositive ? 'Positive' : 'Deficit'}
        trendDirection={isBalancePositive ? 'up' : 'down'}
        secondaryText="Income − expenses"
      />

      {/* 4. This Month's Savings Rate */}
      <StatCard
        title={`${monthLabel} Savings Rate`}
        value={income > 0 ? formatPercentage(savingsRate) : '—'}
        icon={PiggyBank}
        variant="savings"
        badgeText={income > 0 ? (isHealthySavings ? 'Healthy' : 'Low') : undefined}
        trendDirection={isHealthySavings ? 'up' : 'neutral'}
        secondaryText={income > 0 ? 'Percentage of income saved' : 'No income recorded'}
      />
    </div>
 
);
}

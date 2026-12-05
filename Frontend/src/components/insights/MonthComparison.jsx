import React from 'react';
import { comparePreviousMonth } from '../../utils/calculations';
import { formatCurrency } from '../../utils/formatters';

export function MonthComparison({ summary, monthly, monthLabel, currency, loading }) {
  const comparison = summary && monthly ? comparePreviousMonth(summary, monthly) : null;

  return (
    <section className="glass-card insights-comparison" aria-labelledby="month-comparison-heading">
      <h2 id="month-comparison-heading">Month-over-Month Comparison</h2>
      {loading ? (
        <p role="status">Loading your comparison…</p>
      ) : !comparison ? (
        <p role="status">The monthly comparison is unavailable. Refresh the dashboard to try again.</p>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th scope="col">{monthLabel}</th>
                <th scope="col">{comparison.label}</th>
              </tr>
            </thead>
            <tbody>
              {comparison.metrics.map(({ label, current, previous }) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{formatCurrency(current, currency)}</td>
                  <td>{comparison.hasPrevious ? formatCurrency(previous, currency) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {summary.transaction_count === 0 && <p>No transactions were recorded for {monthLabel}.</p>}
          {!comparison.hasPrevious && <p>No transactions were recorded for {comparison.label}.</p>}
        </>
      )}
    </section>
  );
}

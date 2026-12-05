import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthModal } from './components/auth/AuthModal';
import { LandingPage } from './components/landing/LandingPage';

import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { Hero } from './components/layout/Hero';
import { KPIGrid } from './components/cards/KPIGrid';
import { CashFlowChart } from './components/charts/CashFlowChart';
import { CategoryDonutChart } from './components/charts/CategoryDonutChart';
import { NeedsVsWantsChart } from './components/charts/NeedsVsWantsChart';
import { FinancialInsights } from './components/insights/FinancialInsights';
import { MonthComparison } from './components/insights/MonthComparison';
import { TransactionTable } from './components/transactions/TransactionTable';
import { TransactionsPage } from './components/transactions/TransactionsPage';
import { SystemStatusModal } from './components/status/SystemStatusModal';
import { ErrorBanner } from './components/common/ErrorBanner';
import { MonthSelector } from './components/common/MonthSelector';
import { IncomePage } from './components/income/IncomePage';
import { formatCurrency, formatPercentage } from './utils/formatters';
import { useFinanceData } from './hooks/useFinanceData';
import { deleteTransaction, updateTransaction } from './api/financeApi';
import { Bot, PlusCircle, Upload, Calendar, TrendingDown } from 'lucide-react';
import { AddTransactionModal } from './components/transactions/AddTransactionModal';
import { ImportCSVModal } from './components/transactions/ImportCSVModal';
import { GoalTracker } from './components/goals/GoalTracker';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AIAssistant } from './components/assistant/AIAssistant';
import { FloatingAIAssistant } from './components/assistant/FloatingAIAssistant';

function UnusualExpensesAlert({ unusualExpenses, anomalyLoading, currency = 'INR' }) {
  return (
    <div
      className="glass-card"
      style={{
        padding: '1.5rem',
        marginBottom: '1.5rem'
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1rem'
        }}
      >
        <div>
          <h2
            style={{
              margin: '0.25rem 0 0',
              fontSize: '1.3rem',
              fontWeight: 800,
              color: '#ffffff'
            }}
          >
            Unusual Expenses
          </h2>
          <p
            style={{
              margin: '0.35rem 0 0',
              fontSize: '0.82rem',
              color: 'var(--text-muted)'
            }}
          >
            Expenses that are much higher than usual for their category.
          </p>
        </div>

        {!anomalyLoading && unusualExpenses?.status === 'success' && (
          <div
            style={{
              padding: '0.45rem 0.75rem',
              borderRadius: '999px',
              background: 'rgba(245, 158, 11, 0.12)',
              color: '#fbbf24',
              fontSize: '0.78rem',
              fontWeight: 800
            }}
          >
            {unusualExpenses.detected_count || 0} detected
          </div>
        )}
      </div>

      {anomalyLoading ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Analyzing your expenses...
        </div>
      ) : unusualExpenses?.status !== 'success' ? (
        <div style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          {unusualExpenses?.message || 'Detection unavailable'}
        </div>
      ) : unusualExpenses.unusual_expenses?.length === 0 ? (
        <div
          style={{
            padding: '1rem',
            borderRadius: '10px',
            background: 'rgba(34, 197, 94, 0.08)',
            color: '#86efac',
            fontSize: '0.9rem',
            fontWeight: 600
          }}
        >
          No unusually high expenses found in categories with enough history.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '0.65rem' }}>
          {unusualExpenses.unusual_expenses.slice(0, 5).map((item) => (
            <div
              key={item.transaction_id}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto',
                gap: '1rem',
                alignItems: 'center',
                padding: '0.8rem 0.9rem',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px'
              }}
            >
              <div>
                <div
                  style={{
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.9rem'
                  }}
                >
                  {item.category || 'Expense'}
                </div>
                <div
                  style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.75rem',
                    marginTop: '0.2rem'
                  }}
                >
                  {item.date} · {item.usual_amount == null ? 'Higher than usual' : `Usual amount: ${formatCurrency(item.usual_amount, currency)}`}
                </div>
              </div>
              <div
                style={{
                  color: '#ffffff',
                  fontWeight: 800
                }}
              >
                {formatCurrency(item.amount || 0, currency)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DashboardContent() {
  const { user } = useAuth();
  const readOnly = Boolean(user?.is_demo);

  const [currentTab, setCurrentTab] = useState('overview');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddTransactionOpen, setIsAddTransactionOpen] = useState(false);
  const [isImportCSVOpen, setIsImportCSVOpen] = useState(false);
  const [editTransaction, setEditTransaction] = useState(null);
  const [pendingRemoval, setPendingRemoval] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');
  const [transactionNotice, setTransactionNotice] = useState('');
  const {
    loading,
    refreshing,
    monthLoading,
    refreshState,
    failedSections,
    error,
    currency,
    lastUpdated,
    selectedYear,
    selectedMonth,
    availableMonths,
    monthSummary,
    monthCategories,
    monthTransactions,
    monthTransactionsAvailable,
    summary,
    categories,
    monthly,
    transactions,
    isTransactionsLive,
    expensePrediction,
    unusualExpenses,
    systemHealth,
    handleSelectMonth,
    handleAddTransaction,
    refreshAfterTransaction,
    refetch
  } = useFinanceData(user);

  const predictionLoading = loading || refreshing;
  const anomalyLoading = predictionLoading;

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const forecastMonthLabel = (value) => {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? '');
    return match ? `${monthNames[Number(match[2]) - 1]} ${match[1]}` : '';
  };
  const predictionMonthLabel = forecastMonthLabel(expensePrediction?.prediction_month);
  const historyThroughLabel = forecastMonthLabel(expensePrediction?.history_through_month);
  const comparisonMonthLabel = forecastMonthLabel(expensePrediction?.comparison_month);
  const forecastHistoryLabel = expensePrediction?.history_includes_current_month
    ? `${historyThroughLabel} to date`
    : historyThroughLabel;

  const effectiveYear = selectedYear;
  const effectiveMonth = selectedMonth;

  const currentMonthLabel =
    effectiveMonth && effectiveYear
      ? `${monthNames[effectiveMonth - 1]} ${effectiveYear}`
      : 'Selected Month';

  const highestSpendingCategory = monthCategories[0];

  const avgMonthlyExpense =
    monthly && monthly.length > 0
      ? Math.round(
          monthly.reduce((sum, m) => sum + (m.total_expense || 0), 0) /
            monthly.length
        )
      : 0;

  const avgMonthlyIncome =
    monthly && monthly.length > 0
      ? Math.round(
          monthly.reduce((sum, m) => sum + (m.total_income || 0), 0) /
            monthly.length
        )
      : 0;



  const saveTransaction = async (fields) => {
    if (editTransaction) {
      await updateTransaction(editTransaction.transaction_id, fields);
      await refreshAfterTransaction();
    } else {
      await handleAddTransaction(fields);
    }
    setTransactionNotice(editTransaction ? 'Transaction updated.' : 'Transaction recorded.');
  };

  const transactionActions = {
    onEdit: setEditTransaction,
    onDelete: (transaction) => {
      setRemoveError('');
      setPendingRemoval(transaction);
    }
  };

  const confirmRemoval = async () => {
    if (!pendingRemoval || removing) return;
    setRemoving(true);
    setRemoveError('');
    try {
      await deleteTransaction(pendingRemoval.transaction_id);
      setPendingRemoval(null);
      setTransactionNotice('Transaction removed from your ledger.');
      await refreshAfterTransaction();
    } catch (err) {
      setRemoveError(err.message || 'Could not remove the transaction.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="app-container">
      <div className="app-bg-glow" />

      <Sidebar
        currentTab={currentTab}
        onSelectTab={(tab) => setCurrentTab(tab)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() =>
          setIsSidebarCollapsed((prev) => !prev)
        }
      />

      <div className="app-main">
        <Header
          systemHealth={systemHealth}
          onRefresh={refetch}
          isRefreshing={refreshing}
          onOpenStatusModal={() => setIsStatusModalOpen(true)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />

        <main className="main-content animate-fade-in">
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '0.7rem',
              marginBottom: '1.25rem'
            }}
          >
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setIsImportCSVOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.7rem 1rem',
                borderRadius: '12px',
                fontWeight: 700
              }}
            >
              <Upload size={18} />
              Import CSV
            </button>

            <button
              type="button"
              className="btn-gradient"
              disabled={readOnly}
              onClick={() => setIsAddTransactionOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.7rem 1rem',
                borderRadius: '12px',
                fontWeight: 700,
                boxShadow: '0 8px 24px rgba(99, 102, 241, 0.25)'
              }}
            >
              <PlusCircle size={18} />
              Add Transaction
            </button>
          </div>

          {readOnly && <p className="demo-notice">Read-only demo. Sign in to your own account to add or edit records.</p>}
          {(refreshState === 'loading' || refreshState === 'refreshing') && (
            <p role="status">{loading ? 'Loading dashboard data…' : 'Refreshing dashboard data…'}</p>
          )}
          {transactionNotice && (
            <div className="transaction-notice">
              <span role="status">{transactionNotice}</span>
              <button type="button" className="btn-ghost" onClick={() => setTransactionNotice('')}>Dismiss</button>
            </div>
          )}
          {error && (
            <ErrorBanner
              message={error}
              onRetry={refetch}
              isRefreshing={loading || refreshing || monthLoading}
              partial={refreshState !== 'failed'}
            />
          )}

          {/* OVERVIEW */}
          {currentTab === 'overview' && (
            <>
              <Hero
                summary={monthSummary}
                loading={loading || monthLoading || refreshing}
                currency={currency}
                lastUpdated={lastUpdated}
              />

              {/* Interactive Month Selector Bar */}
              <div
                className="glass-card period-toolbar"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1.5rem',
                  padding: '1rem 1.4rem',
                  flexWrap: 'wrap',
                  gap: '1rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      boxShadow: '0 4px 14px rgba(99, 102, 241, 0.3)'
                    }}
                  >
                    <Calendar size={19} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Active Timeframe
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800, color: '#ffffff' }}>
                      {currentMonthLabel} Financial Summary
                    </h3>
                  </div>
                </div>

                <MonthSelector
                  selectedYear={effectiveYear}
                  selectedMonth={effectiveMonth}
                  onSelectMonth={handleSelectMonth}
                  availableMonths={availableMonths}
                  disabled={loading || refreshing}
                />
              </div>

              <KPIGrid
                summary={monthSummary}
                monthLabel={currentMonthLabel}
                currency={currency}
                loading={loading || refreshing || monthLoading}
              />

              {/* Highest Spending Category Highlight for Selected Month */}
              {highestSpendingCategory && (
                <div
                  className="glass-card"
                  style={{
                    padding: '1.1rem 1.4rem',
                    marginBottom: '1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    flexWrap: 'wrap',
                    borderLeft: '4px solid #f43f5e',
                    background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.08) 0%, rgba(15, 23, 42, 0.6) 100%)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div
                      style={{
                        width: '38px',
                        height: '38px',
                        borderRadius: '10px',
                        backgroundColor: 'rgba(244, 63, 94, 0.15)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fb7185'
                      }}
                    >
                      <TrendingDown size={20} />
                    </div>
                    <div>
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fb7185', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Highest Spending Category ({currentMonthLabel})
                      </span>
                      <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#ffffff', marginTop: '2px' }}>
                        {highestSpendingCategory.category}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#ffffff' }}>
                      {formatCurrency(highestSpendingCategory.total_spending, currency)}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '2px' }}>
                      {monthSummary?.expenses > 0
                        ? `${((highestSpendingCategory.total_spending / monthSummary.expenses) * 100).toFixed(1)}% of this month's expenses`
                        : `${highestSpendingCategory.transaction_count} transactions`}
                    </div>
                  </div>
                </div>
              )}

              <div
                className="glass-card"
                style={{
                  padding: '1.5rem',
                  marginBottom: '1.5rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.9rem'
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '1rem'
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: '#818cf8',
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em'
                      }}
                    >
                      Intelligent Forecast
                    </div>
                    <h2
                      style={{
                        margin: '0.25rem 0 0',
                        fontSize: '1.35rem',
                        fontWeight: 800,
                        color: '#ffffff'
                      }}
                    >
                      {predictionMonthLabel ? `Expense forecast for ${predictionMonthLabel}` : 'Expense forecast'}
                    </h2>
                    <p
                      style={{
                        margin: '0.35rem 0 0',
                        fontSize: '0.82rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      {expensePrediction?.method === 'previous_month_baseline'
                        ? 'Baseline estimate using your latest recorded expense month'
                        : 'Estimated from your historical spending patterns'}
                      {forecastHistoryLabel && ` · Expense history through ${forecastHistoryLabel}`}
                    </p>
                  </div>

                  <div
                    style={{
                      minWidth: '180px',
                      textAlign: 'right'
                    }}
                  >
                    {predictionLoading ? (
                      <div
                        style={{
                          fontSize: '1rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        Calculating...
                      </div>
                    ) : expensePrediction?.status === 'success' ? (
                      <>
                        <div
                          style={{
                            fontSize: '2rem',
                            fontWeight: 900,
                            color: '#ffffff'
                          }}
                        >
                          ₹{Number(
                            expensePrediction.predicted_next_month_expense || 0
                          ).toLocaleString('en-IN', {
                            maximumFractionDigits: 0
                          })}
                        </div>
                        {comparisonMonthLabel && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                            Recorded spending: {forecastHistoryLabel} vs {comparisonMonthLabel}{' '}
                            ({formatPercentage(expensePrediction.spending_change_percent)})
                          </div>
                        )}
                      </>
                    ) : (
                      <div
                        style={{
                          fontSize: '0.9rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        {expensePrediction?.message ||
                          'Prediction unavailable'}
                      </div>
                    )}
                  </div>
                </div>

                {expensePrediction?.status === 'success' && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns:
                        'repeat(auto-fit, minmax(160px, 1fr))',
                      gap: '0.75rem',
                      paddingTop: '0.9rem',
                      borderTop: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        Prediction Month
                      </div>
                      <div
                        style={{
                          marginTop: '0.2rem',
                          fontWeight: 700,
                          color: '#ffffff'
                        }}
                      >
                        {predictionMonthLabel}
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        Average of Up to 3 Recorded Months
                      </div>
                      <div
                        style={{
                          marginTop: '0.2rem',
                          fontWeight: 700,
                          color: '#ffffff'
                        }}
                      >
                        ₹{Number(
                          expensePrediction.recent_average_3_months || 0
                        ).toLocaleString('en-IN', {
                          maximumFractionDigits: 0
                        })}
                      </div>
                    </div>

                    <div>
                      <div
                        style={{
                          fontSize: '0.72rem',
                          color: 'var(--text-muted)'
                        }}
                      >
                        Latest Recorded Expenses
                      </div>
                      <div
                        style={{
                          marginTop: '0.2rem',
                          fontWeight: 700,
                          color: '#ffffff'
                        }}
                      >
                        ₹{Number(
                          expensePrediction.previous_month_expense || 0
                        ).toLocaleString('en-IN', {
                          maximumFractionDigits: 0
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <TransactionTable
                transactions={monthTransactions}
                currency={currency}
                loading={loading || monthLoading}
                isLive={isTransactionsLive}
                searchQuery={searchQuery}
                title={`${currentMonthLabel} Transactions`}
                subtitle={`Transactions recorded for ${currentMonthLabel}`}
              />
            </>
          )}

          {/* TRANSACTIONS */}
          {currentTab === 'transactions' && (
            <div className="transactions-page">
              <TransactionsPage
                monthLabel={currentMonthLabel}
                monthPicker={{
                  selectedYear: effectiveYear,
                  selectedMonth: effectiveMonth,
                  onSelectMonth: handleSelectMonth,
                  availableMonths,
                  disabled: loading || refreshing
                }}
                monthSummary={failedSections.includes('monthSummary') ? null : monthSummary}
                monthTransactions={monthTransactions}
                monthAvailable={monthTransactionsAvailable}
                recentTransactions={transactions}
                recentAvailable={isTransactionsLive}
                loading={loading || refreshing}
                monthLoading={monthLoading}
                currency={currency}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                transactionActions={readOnly ? undefined : transactionActions}
              />
              <UnusualExpensesAlert
                unusualExpenses={failedSections.includes('unusualExpenses') ? null : unusualExpenses}
                anomalyLoading={anomalyLoading}
                currency={currency}
              />
            </div>
          )}

          {/* EXPENSES */}
          {currentTab === 'expenses' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.5rem'
              }}
            >
              <div>
                <h1
                  style={{
                    fontSize: '1.75rem',
                    fontWeight: 800,
                    color: '#ffffff',
                    margin: 0
                  }}
                >
                  Expense Analytics
                </h1>

                <p
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)',
                    marginTop: '0.25rem'
                  }}
                >
                  Understand where your money goes and balance your Needs vs Wants
                </p>
              </div>

              {/* Timeframe Selector Bar for Expenses */}
              <div
                className="glass-card period-toolbar"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '1rem 1.4rem',
                  flexWrap: 'wrap',
                  gap: '1rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                      boxShadow: '0 4px 14px rgba(99, 102, 241, 0.3)'
                    }}
                  >
                    <Calendar size={19} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Active Timeframe
                    </div>
                    <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800, color: '#ffffff' }}>
                      {currentMonthLabel} Expense Breakdown
                    </h3>
                  </div>
                </div>

                <MonthSelector
                  selectedYear={effectiveYear}
                  selectedMonth={effectiveMonth}
                  onSelectMonth={handleSelectMonth}
                  availableMonths={availableMonths}
                  disabled={loading || refreshing}
                />
              </div>

              {/* Needs vs Wants Analysis Chart and Actionable Insights */}
              <NeedsVsWantsChart
                transactions={monthTransactions}
                currency={currency}
                loading={loading || monthLoading}
                currentMonthLabel={currentMonthLabel}
                monthlyIncome={monthSummary?.income ?? 0}
                userId={user?.id || user?.user_id}
              />

              <CategoryDonutChart
                categories={monthCategories}
                currency={currency}
                loading={loading || monthLoading}
                title="Spending Breakdown by Category"
                subtitle={`Distribution of expenses for ${currentMonthLabel}`}
              />

              <TransactionTable
                transactions={monthTransactions.filter(
                  (t) =>
                    (t.transaction_type || '').toLowerCase() ===
                    'expense'
                )}
                currency={currency}
                loading={loading || monthLoading}
                isLive={isTransactionsLive}
                searchQuery={searchQuery}
                title={`${currentMonthLabel} Expenses`}
                subtitle={`Expense transactions recorded for ${currentMonthLabel}`}
              />
            </div>
          )}

          {/* INCOME */}
          {currentTab === 'income' && (
            <IncomePage
              monthLabel={currentMonthLabel}
              monthPicker={{
                selectedYear: effectiveYear,
                selectedMonth: effectiveMonth,
                onSelectMonth: handleSelectMonth,
                availableMonths,
                disabled: loading || refreshing
              }}
              transactions={monthTransactions}
              available={monthTransactionsAvailable}
              loading={loading || monthLoading || refreshing}
              currency={currency}
              searchQuery={searchQuery}
            />
          )}

          {/* ANALYTICS */}
          {currentTab === 'analytics' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.5rem'
              }}
            >
              <div>
                <h1
                  style={{
                    fontSize: '1.75rem',
                    fontWeight: 800,
                    color: '#ffffff',
                    margin: 0
                  }}
                >
                  Financial Analytics
                </h1>

                <p
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)',
                    marginTop: '0.25rem'
                  }}
                >
                  Explore your financial trends and spending patterns
                </p>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'repeat(auto-fit, minmax(min(100%, 460px), 1fr))',
                  gap: '1.5rem'
                }}
              >
                <CashFlowChart
                  monthlyData={monthly}
                  currency={currency}
                  loading={loading}
                />

                <CategoryDonutChart
                  categories={categories}
                  currency={currency}
                  loading={loading}
                  title="All-Time Spending by Category"
                  subtitle="Expense distribution across all recorded months"
                />
              </div>
            </div>
          )}

          {/* INSIGHTS */}
          {currentTab === 'insights' && (
            <div className="insights-page">
              <div className="glass-card period-toolbar insights-toolbar">
                <h1>Financial Insights</h1>
                <MonthSelector
                  selectedYear={effectiveYear}
                  selectedMonth={effectiveMonth}
                  onSelectMonth={handleSelectMonth}
                  availableMonths={availableMonths}
                  disabled={loading || refreshing}
                />
              </div>

              <MonthComparison
                monthLabel={currentMonthLabel}
                summary={failedSections.includes('monthSummary') ? null : monthSummary}
                monthly={failedSections.includes('monthly') ? null : monthly}
                loading={loading || refreshing || monthLoading}
                currency={currency}
              />

              <FinancialInsights
                summary={failedSections.includes('summary') ? null : summary}
                categories={failedSections.includes('categories') ? undefined : categories}
                monthly={failedSections.includes('monthly') ? undefined : monthly}
                loading={loading || refreshing}
                currency={currency}
              />
            </div>
          )}

          {/* GOALS */}
          {currentTab === 'goals' && (
            <GoalTracker
              readOnly={readOnly}
              currency={currency}
              onGoalsChanged={refetch}
              monthly={monthly}
              transactions={transactions}
              summary={summary}
            />
          )}

          {/* AI ASSISTANT */}
          {currentTab === 'ai-assistant' && (
            <AIAssistant
              user={user}
              currency={currency}
              summary={summary}
              categories={categories}
              onNavigate={(tab) => setCurrentTab(tab)}
            />
          )}

          {/* SETTINGS */}
          {currentTab === 'settings' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '1.5rem',
                maxWidth: '800px'
              }}
            >
              <div>
                <h1
                  style={{
                    fontSize: '1.75rem',
                    fontWeight: 800,
                    color: '#ffffff',
                    margin: 0
                  }}
                >
                  Account Settings
                </h1>

                <p
                  style={{
                    fontSize: '0.85rem',
                    color: 'var(--text-muted)',
                    marginTop: '0.25rem'
                  }}
                >
                  Manage your FinanceIQ account preferences
                </p>
              </div>

              <div
                className="glass-card"
                style={{
                  padding: '1.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1.25rem'
                }}
              >
                <h3
                  style={{
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    color: '#ffffff',
                    margin: 0
                  }}
                >
                  Profile Information
                </h3>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '1rem'
                  }}
                >
                  <div
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor:
                        'rgba(255, 255, 255, 0.03)',
                      border:
                        '1px solid var(--border-subtle)'
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      User ID
                    </div>

                    <div
                      style={{
                        fontSize: '1rem',
                        fontWeight: 700,
                        color: '#818cf8',
                        marginTop: '2px'
                      }}
                    >
                      {user?.user_id}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor:
                        'rgba(255, 255, 255, 0.03)',
                      border:
                        '1px solid var(--border-subtle)'
                    }}
                  >
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      Email
                    </div>

                    <div
                      style={{
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        color: '#ffffff',
                        marginTop: '2px'
                      }}
                    >
                      {user?.email}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 0',
                    borderTop:
                      '1px solid var(--border-subtle)'
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        color: '#ffffff'
                      }}
                    >
                      Display Currency
                    </div>

                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      Indian Rupee (INR)
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 0',
                    borderTop:
                      '1px solid var(--border-subtle)'
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 600,
                        color: '#ffffff'
                      }}
                    >
                      System Health
                    </div>

                    <div
                      style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)'
                      }}
                    >
                      Inspect API and PostgreSQL status
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      setIsStatusModalOpen(true)
                    }
                    className="btn-primary"
                  >
                    Open Diagnostics
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <SystemStatusModal
        isOpen={isStatusModalOpen}
        onClose={() => setIsStatusModalOpen(false)}
        systemHealth={systemHealth}
        onRefresh={refetch}
        isRefreshing={refreshing}
      />

      {(isAddTransactionOpen || editTransaction) && (
        <AddTransactionModal
          key={editTransaction?.transaction_id ?? 'new'}
          transaction={editTransaction}
          onClose={() => {
            setIsAddTransactionOpen(false);
            setEditTransaction(null);
          }}
          onAddTransaction={saveTransaction}
          currency={currency}
        />
      )}

      {pendingRemoval && (
        <div className="transaction-dialog-overlay">
          <section className="glass-card transaction-dialog" role="dialog" aria-modal="true" aria-labelledby="remove-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !removing) setPendingRemoval(null);
            }}>
            <h2 id="remove-title">Remove transaction?</h2>
            <p>{pendingRemoval.category} · {formatCurrency(pendingRemoval.amount, currency)} · {pendingRemoval.date}</p>
            {removeError && <p role="alert">{removeError}</p>}
            <div className="transaction-dialog-actions">
              <button type="button" className="btn-secondary" autoFocus disabled={removing} onClick={() => setPendingRemoval(null)}>Cancel</button>
              <button type="button" className="btn-danger" disabled={removing} onClick={confirmRemoval}>{removing ? 'Removing…' : 'Remove transaction'}</button>
            </div>
          </section>
        </div>
      )}

      <ImportCSVModal
        isOpen={isImportCSVOpen}
        readOnly={readOnly}
        onClose={() => setIsImportCSVOpen(false)}
        onImportSuccess={refreshAfterTransaction}
      />

      <FloatingAIAssistant
        user={user}
        currency={currency}
        summary={summary}
      />
    </div>
  );
}

function AuthScreen({ initialTab = 'login' }) {
  return <AuthModal initialTab={initialTab} />;
}

export default function App() {
  const [showAuth, setShowAuth] = useState(false);
  const [authTab, setAuthTab] = useState('login');

  return (
    <AuthProvider>
      <AppGate
        showAuth={showAuth}
        setShowAuth={setShowAuth}
        authTab={authTab}
        setAuthTab={setAuthTab}
      />
    </AuthProvider>
  );
}

function AppGate({
  showAuth,
  setShowAuth,
  authTab,
  setAuthTab
}) {
  const { user, isAuthenticated, checkingSession, sessionExpired } = useAuth();
  const [previewUserMode, setPreviewUserMode] = useState(false);

  useEffect(() => {
    if (sessionExpired) {
      setPreviewUserMode(false);
      setAuthTab('login');
      setShowAuth(true);
    }
  }, [sessionExpired, setAuthTab, setShowAuth]);

  if (checkingSession) return <p className="session-status" role="status">Checking your session…</p>;

  if (isAuthenticated) {
    if (user?.role === 'admin' && !previewUserMode) {
      return (
        <div style={{ position: 'relative' }}>
          <AdminDashboard
            onPreviewUserDashboard={() => setPreviewUserMode(true)}
          />
        </div>
      );
    }

    return (
      <div style={{ position: 'relative' }}>
        {user?.role === 'admin' && previewUserMode && (
          <div
            onClick={() => setPreviewUserMode(false)}
            style={{
              position: 'fixed',
              bottom: '24px',
              left: '24px',
              zIndex: 9999,
              backgroundColor: '#ef4444',
              color: '#ffffff',
              padding: '10px 18px',
              borderRadius: '999px',
              boxShadow: '0 8px 30px rgba(239, 68, 68, 0.45)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              border: '1px solid rgba(255, 255, 255, 0.2)'
            }}
            title="Click to return to Admin Dashboard"
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#ffffff' }} />
            <span>Admin Preview Active • Return to Admin Console →</span>
          </div>
        )}
        <DashboardContent />
      </div>
    );
  }

  if (showAuth) {
    return (
      <div style={{ position: 'relative' }}>
        <AuthScreen initialTab={authTab} />

        <button
          type="button"
          onClick={() => setShowAuth(false)}
          style={{
            position: 'fixed',
            top: '18px',
            left: '18px',
            zIndex: 200,
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.15)',
            background: 'rgba(15,23,42,0.8)',
            color: '#ffffff',
            cursor: 'pointer',
            backdropFilter: 'blur(12px)'
          }}
        >
          ← Back
        </button>
      </div>
    );
  }

  return (
    <LandingPage
      onGetStarted={() => {
        setAuthTab('signup');
        setShowAuth(true);
      }}
      onLogin={() => {
        setAuthTab('login');
        setShowAuth(true);
      }}
    />
  );
}

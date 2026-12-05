import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getSummary, getMonthSummary, getAvailableMonths, getCategories, getMonthly,
  getHealth, getDatabaseTest, getRecentTransactions, createTransaction,
  getExpensePrediction, getUnusualExpenses
} from '../api/financeApi';

const sections = {
  availableMonths: 'available months',
  monthSummary: 'selected-month summary',
  monthDetails: 'selected-month transactions and categories',
  summary: 'overall totals',
  categories: 'categories',
  monthly: 'monthly trends',
  recent: 'recent transactions',
  expensePrediction: 'expense forecast',
  unusualExpenses: 'unusual expenses',
  api: 'API readiness',
  database: 'database diagnostics'
};

const dashboardSections = Object.keys(sections).filter((key) => key !== 'api' && key !== 'database');
const sameMonth = (a, b) => a?.year === b?.year && a?.month === b?.month;

async function loadMonthSummary(userId, period) {
  if (!period) throw new Error('Select a month once the available months load.');
  const result = await getMonthSummary(userId, period.year, period.month);
  if (!sameMonth(result, period)) throw new Error('The server returned a different month.');
  return result;
}

async function loadMonthDetails(userId, period) {
  if (!period) throw new Error('Select a month once the available months load.');
  const pageSize = 1000;
  const [categories, firstPage] = await Promise.all([
    getCategories(period), getRecentTransactions(userId, pageSize, period)
  ]);
  const transactions = [...firstPage.data];
  let page = firstPage.data;
  while (page.length === pageSize) {
    ({ data: page } = await getRecentTransactions(userId, pageSize, period, transactions.length));
    transactions.push(...page);
  }
  return { ...period, categories, transactions };
}

export function useFinanceData(currentUser) {
  const userId = currentUser?.user_id;
  const [data, setData] = useState({});
  const [period, setPeriod] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [monthLoading, setMonthLoading] = useState(false);
  const [failures, setFailures] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const selection = useRef(null);
  const revision = useRef(0);
  const fullRequest = useRef(null);

  const fetchData = useCallback((initial = false, afterWrite = false) => {
    if (!userId) return;
    if (!afterWrite && fullRequest.current?.userId === userId) {
      return fullRequest.current.promise;
    }

    const requestId = ++revision.current;
    setMonthLoading(false);
    if (!initial) setRefreshing(true);

    const promise = (async () => {
      const startTime = performance.now();
      const monthsRequest = getAvailableMonths();
      const periodRequest = monthsRequest.then(
        (months) => {
          if (requestId !== revision.current) return;
          const previous = selection.current;
          const next = months.find((item) => sameMonth(item, previous)) ?? months[0];
          if (next) {
            selection.current = next;
            setPeriod(next);
          }
          return next;
        },
        () => {
          return selection.current;
        }
      );

      const requests = {
        availableMonths: monthsRequest,
        monthSummary: periodRequest.then((month) => loadMonthSummary(userId, month)),
        monthDetails: periodRequest.then((month) => loadMonthDetails(userId, month)),
        summary: getSummary(),
        categories: getCategories(),
        monthly: getMonthly(),
        recent: getRecentTransactions(userId, 1000),
        expensePrediction: getExpensePrediction(),
        unusualExpenses: getUnusualExpenses(),
        api: getHealth(),
        database: getDatabaseTest()
      };
      const keys = Object.keys(requests);
      const results = await Promise.allSettled(Object.values(requests));
      if (requestId !== revision.current) return;

      const values = {};
      const errors = {};
      let apiStatus = 'disconnected';
      results.forEach((result, index) => {
        const key = keys[index];
        if (result.status === 'fulfilled') {
          values[key] = result.value;
          if (key === 'api') apiStatus = result.value.status === 'healthy' ? 'connected' : 'degraded';
        } else {
          errors[key] = result.reason?.message || 'Request failed.';
          if (key === 'api' && result.reason?.status === 503) apiStatus = 'degraded';
        }
      });
      setData((previous) => ({
        ...previous,
        ...values,
        systemHealth: {
          api: apiStatus,
          database: values.database?.database === 'connected' ? 'connected' : 'disconnected',
          totalTransactions: values.database?.transaction_count ?? 0,
          dbLatencyMs: Math.round(performance.now() - startTime)
        }
      }));
      setFailures(errors);
      if (Object.keys(errors).length === 0) setLastUpdated(new Date());
      setLoading(false);
      setRefreshing(false);
      fullRequest.current = null;
    })();
    fullRequest.current = { userId, promise };
    return promise;
  }, [userId]);

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  const handleSelectMonth = async (year, month) => {
    const next = { year, month };
    if (fullRequest.current || sameMonth(next, selection.current)) return;
    const requestId = ++revision.current;
    selection.current = next;
    setPeriod(next);
    setMonthLoading(true);
    const [summary, details] = await Promise.allSettled([
      loadMonthSummary(userId, next), loadMonthDetails(userId, next)
    ]);
    if (requestId !== revision.current) return;
    setData((previous) => ({
      ...previous, monthSummary: summary.value, monthDetails: details.value
    }));
    setFailures(({ monthSummary, monthDetails, ...otherFailures }) => ({
      ...otherFailures,
      ...(summary.status === 'rejected' ? { monthSummary: summary.reason.message } : {}),
      ...(details.status === 'rejected' ? { monthDetails: details.reason.message } : {})
    }));
    setMonthLoading(false);
  };

  const refreshAfterTransaction = () => fetchData(false, true);

  const handleAddTransaction = async (transaction) => {
    await createTransaction(transaction);
    await refreshAfterTransaction();
  };

  const failedSections = Object.keys(failures);
  const refreshState = loading ? 'loading' : refreshing || monthLoading ? 'refreshing' :
    failedSections.length === 0 ? 'success' :
    dashboardSections.every((key) => key in failures) ? 'failed' : 'partial';
  const error = failedSections.length
    ? failedSections.map((key) => `${sections[key]} (${failures[key]})`).join(', ')
    : null;

  return {
    loading,
    refreshing,
    monthLoading,
    refreshState,
    failedSections,
    error,
    currency: 'INR',
    lastUpdated,
    selectedYear: period?.year,
    selectedMonth: period?.month,
    availableMonths: data.availableMonths ?? [],
    monthSummary: sameMonth(period, data.monthSummary) ? data.monthSummary : null,
    monthCategories: sameMonth(period, data.monthDetails) ? data.monthDetails?.categories ?? [] : [],
    monthTransactions: sameMonth(period, data.monthDetails) ? data.monthDetails?.transactions ?? [] : [],
    monthTransactionsAvailable: Boolean(data.monthDetails && sameMonth(period, data.monthDetails) && !failures.monthDetails),
    summary: data.summary,
    categories: data.categories ?? [],
    monthly: data.monthly ?? [],
    transactions: data.recent?.data ?? [],
    isTransactionsLive: Boolean(data.recent?.isLive && !failures.recent),
    expensePrediction: data.expensePrediction,
    unusualExpenses: data.unusualExpenses,
    systemHealth: data.systemHealth ?? { api: 'checking', database: 'checking', totalTransactions: 0, dbLatencyMs: null },
    handleSelectMonth,
    handleAddTransaction,
    refreshAfterTransaction,
    refetch: () => fetchData()
  };
}

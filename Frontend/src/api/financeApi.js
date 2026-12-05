/**
 * FinanceIQ Personal Finance API Service Layer
 * Automatically attaches session token and scopes requests to user_id.
 */

const API_BASE = '/api';

/**
 * Robust JSON fetcher with authorization token attachment and timeout
 */
async function fetchJSON(endpoint, { timeout = 12000, headers, ...options } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const token = localStorage.getItem('financeiq_token');
  const authHeaders = token ? { 'Authorization': `Bearer ${token}` } : {};

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        ...authHeaders,
        ...headers,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 401 && token && token === localStorage.getItem('financeiq_token') &&
          (!endpoint.startsWith('/auth/') || endpoint === '/auth/me')) {
        window.dispatchEvent(new Event('financeiq:session-expired'));
      }
      let errorMsg = `API Error: ${response.status} ${response.statusText}`;
      try {
        const errorData = await response.json();
        if (errorData?.detail) {
          errorMsg = Array.isArray(errorData.detail)
            ? errorData.detail.map(({ loc, msg }) => `${loc?.at(-1) || 'Input'}: ${msg}`).join(' ')
            : errorData.detail;
        }
      } catch {
        // Fall back to default status text
      }
      const error = new Error(errorMsg);
      error.status = response.status;
      throw error;
    }

    return await response.json();
  } catch (err) {
    if (controller.signal.aborted) {
      const message = options.method && options.method !== 'GET'
        ? 'The request timed out. Check the dashboard before submitting again.'
        : 'The server took too long to respond. Try refreshing again.';
      throw new Error(message, { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

// ==========================================
// AUTHENTICATION SERVICES
// ==========================================

export async function loginUser(email, password) {
  return await fetchJSON('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

export async function signupUser(payload) {
  return await fetchJSON('/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export async function demoLoginUser() {
  return await fetchJSON('/auth/demo-login', {
    method: 'POST'
  });
}

export async function requestForgotPassword(email) {
  return await fetchJSON('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email })
  });
}

export async function fetchCurrentUser() {
  return await fetchJSON('/auth/me');
}

// ==========================================
// TRANSACTIONS MANAGEMENT
// ==========================================

export async function createTransaction(data) {
  return await fetchJSON('/transactions', {
    method: 'POST',
    body: JSON.stringify(data)
  });
}

export async function updateTransaction(id, data) {
  return fetchJSON(`/transactions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(data)
  });
}

export async function deleteTransaction(id) {
  return fetchJSON(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function importTransactionsBulk(transactions) {
  return await fetchJSON('/transactions/bulk', {
    method: 'POST',
    timeout: 30000,
    body: JSON.stringify({ transactions })
  });
}

export async function getRecentTransactions(userId, limit = 50, period, offset = 0) {
  const params = new URLSearchParams({ limit, offset });
  if (period) {
    params.set('year', period.year);
    params.set('month', period.month);
  }
  const data = await fetchJSON(`/transactions/recent?${params}`);
  return { data, isLive: true };
}

// ==========================================
// USER-SCOPED PERSONAL ANALYTICS SERVICES
// ==========================================

export async function getSummary() {
  return await fetchJSON('/analytics/summary');
}

export async function getMonthSummary(userId, year, month) {
  const params = new URLSearchParams();
  if (year) params.append('year', year);
  if (month) params.append('month', month);

  const qs = params.toString() ? `?${params.toString()}` : '';
  return await fetchJSON(`/analytics/month-summary${qs}`);
}

export async function getAvailableMonths() {
  return await fetchJSON('/analytics/available-months');
}

export async function getCategories(period) {
  const query = period ? `?${new URLSearchParams({ year: period.year, month: period.month })}` : '';
  return fetchJSON(`/analytics/categories${query}`);
}

export async function getMonthly() {
  return await fetchJSON('/analytics/monthly');
}

export async function getExpensePrediction() {
  return await fetchJSON('/analytics/expense-prediction', { timeout: 20000 });
}

export async function getUnusualExpenses() {
  return await fetchJSON('/analytics/unusual-expenses', { timeout: 20000 });
}

export async function getSpendingSegmentation() {
  return await fetchJSON('/analytics/spending-segmentation');
}

// ==========================================
// DYNAMIC GOAL TRACKER SERVICES
// ==========================================

export async function getGoals() {
  return await fetchJSON('/goals');
}

export async function createGoal(goalData) {
  return await fetchJSON('/goals', {
    method: 'POST',
    body: JSON.stringify(goalData)
  });
}

export async function updateGoal(goalId, goalData) {
  return await fetchJSON(`/goals/${encodeURIComponent(goalId)}`, {
    method: 'PUT',
    body: JSON.stringify(goalData)
  });
}

export async function deleteGoal(goalId) {
  return await fetchJSON(`/goals/${encodeURIComponent(goalId)}`, {
    method: 'DELETE'
  });
}

// ==========================================
// HEALTH & DIAGNOSTICS SERVICES
// ==========================================

export async function getHealth() {
  return await fetchJSON('/health');
}

export async function getDatabaseTest() {
  return await fetchJSON('/database-test');
}

// ==========================================
// ADMIN SERVICES
// ==========================================

export async function getAdminStats() {
  return await fetchJSON('/admin/system-stats');
}

export async function adminDemoLoginUser(email, password) {
  return await fetchJSON('/auth/admin-demo-login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
}

// ==========================================
// AI PERSONAL FINANCE COPILOT SERVICES
// ==========================================

export async function getAiStatus() {
  return await fetchJSON('/ai/status');
}

export async function sendAiChatMessage(message, options = {}) {
  const payload = { message };
  if (options.month) payload.month = options.month;
  if (options.year) payload.year = options.year;
  if (options.comparisonMonths) payload.comparison_months = options.comparisonMonths;
  if (options.openAiOptIn === true) payload.openai_opt_in = true;
  return await fetchJSON('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}


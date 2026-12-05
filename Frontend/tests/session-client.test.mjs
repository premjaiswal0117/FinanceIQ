import assert from 'node:assert/strict';
import { fetchCurrentUser, getSummary, loginUser, sendAiChatMessage } from '../src/api/financeApi.js';

let session = 'test-session';
globalThis.localStorage = { getItem: () => session };
globalThis.window = new EventTarget();
let expiryEvents = 0;
window.addEventListener('financeiq:session-expired', () => { expiryEvents += 1; });

const unauthorized = () => new Response(JSON.stringify({ detail: 'Authentication required' }), { status: 401 });
globalThis.fetch = async (_, options) => {
  assert.equal(options.headers.Authorization, 'Bearer test-session');
  return unauthorized();
};

await assert.rejects(loginUser('member@example.test', 'incorrect'), { status: 401 });
assert.equal(expiryEvents, 0);
await assert.rejects(fetchCurrentUser(), { status: 401 });
assert.equal(expiryEvents, 1);

globalThis.fetch = async () => {
  session = 'new-session';
  return unauthorized();
};
await assert.rejects(getSummary(), { status: 401 });
assert.equal(expiryEvents, 1);
console.log('PASS: protected 401s expire the active session without clearing newer sessions or failed logins.');

const comparisonMonths = [{ year: 2026, month: 8 }, { year: 2026, month: 9 }];
globalThis.fetch = async (url, { body }) => {
  assert.equal(url, '/api/ai/chat');
  assert.deepEqual(JSON.parse(body), { message: 'What about groceries?', comparison_months: comparisonMonths });
  return Response.json({ reply: 'Groceries comparison' });
};
await sendAiChatMessage('What about groceries?', { comparisonMonths });
globalThis.fetch = async (_, { body }) => {
  assert.deepEqual(JSON.parse(body), { message: 'Summarize my expenses', openai_opt_in: true });
  return Response.json({ reply: 'Summary' });
};
await sendAiChatMessage('Summarize my expenses', { openAiOptIn: true });

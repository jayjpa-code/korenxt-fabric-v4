import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeClient } from './fineract.mjs';

const currency = { code: 'PHP' };
const loanActive = { code: 'loanStatusType.active', value: 'Active', active: true };
const loanClosed = { code: 'loanStatusType.closed.obligations.met', value: 'Closed (obligations met)' };
const savingsActive = { code: 'savingsAccountStatusType.active', value: 'Active', active: true };
const savingsClosed = { code: 'savingsAccountStatusType.closed', value: 'Closed' };
const savingsType = { value: 'Savings' };

test('client General portfolio projects only verified native loan and savings rows using the same staff actor', async t => {
  const client = { id: 1, accountNo: '00001', displayName: 'Fixture customer', status: { value: 'Active' }, groups: [] };
  const accounts = {
    loanAccounts: [
      { id: 2, accountNo: '00002', status: loanActive, productName: 'Loan product', currency, loanType: { value: 'Individual' }, inArrears: true },
      { id: 3, accountNo: '00003', status: loanClosed, productName: 'Closed loan', currency, lastActiveTransactionDate: [2026, 12, 1], accountBalance: 123 },
      { id: 4, accountNo: '00004', status: loanActive, productName: 'Restricted fixture' },
    ],
    savingsAccounts: [
      { id: 5, accountNo: '00005', status: savingsActive, productName: 'Savings product', currency, depositType: savingsType },
      { id: 6, accountNo: '00006', status: savingsClosed, productName: 'Closed savings', currency, depositType: savingsType },
      { id: 7, accountNo: '00007', status: savingsActive, productName: 'Fixed deposit', depositType: { value: 'Fixed Deposit' } },
    ],
    shareAccounts: [{ id: 8, accountNo: '00008', productName: 'Shares' }],
  };
  const financial = JSON.stringify(accounts).replace('"inArrears":true', '"inArrears":true,"originalLoan":90071992547409.93,"loanBalance":101.23,"amountPaid":20.00');
  const native = new Map([
    ['/v1/clients/1', JSON.stringify(client)],
    ['/v1/clients/1/accounts', financial],
    ['/v1/loans/2', '{"id":2,"clientId":1}'],
    ['/v1/loans/3', '{"id":3,"clientId":1,"timeline":{"closedOnDate":[2026,12,3]}}'],
    ['/v1/savingsaccounts/5', '{"id":5,"clientId":1,"status":{"active":true},"subStatus":{"blockCredit":true},"summary":{"accountBalance":173.23},"lastActiveTransactionDate":[2026,12,2]}'],
    ['/v1/savingsaccounts/6', '{"id":6,"clientId":1,"timeline":{"closedOnDate":[2026,12,4]}}'],
  ]);
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, { headers, method }) => {
    requests.push(url.pathname);
    assert.equal(url.search, '');
    assert.equal(method, 'GET');
    assert.equal(headers['Fineract-Platform-TenantId'], 'fixture-a');
    assert.equal(headers.Authorization, 'Basic fixture-actor');
    if (url.pathname === '/v1/loans/4') return new Response(null, { status: 403 });
    assert.ok(native.has(url.pathname), url.pathname);
    return new Response(native.get(url.pathname));
  });
  const core = createNativeClient('http://fineract-fixture.invalid/v1', 'fixture-a');
  const actor = { authorization: 'Basic fixture-actor', savingsActions: ['deposit', 'withdrawal'] };
  const profile = await core.general(1, actor);
  assert.deepEqual(requests, ['/v1/clients/1']);
  const result = await core.generalPortfolio(1, actor);
  assert.deepEqual(result.client, profile.client);
  assert.deepEqual(result.general, profile.general);
  assert.equal(Object.hasOwn(profile, 'portfolio'), false);
  assert.deepEqual(result.portfolio.loans.rows.map(row => row.id), [2, 3]);
  assert.equal(result.portfolio.loans.restricted, true);
  const [openLoan, closedLoan] = result.portfolio.loans.rows;
  assert.equal(openLoan.originalLoan, '90071992547409.93');
  assert.equal(openLoan.amountPaid, '20.00');
  assert.equal(openLoan.inArrears, true);
  assert.equal(closedLoan.closed, true);
  assert.equal(closedLoan.closedDate, '2026-12-03');
  assert.equal(closedLoan.originalLoan, null);
  assert.equal(closedLoan.amountPaid, null);
  assert.deepEqual(result.portfolio.savings.rows.map(row => row.id), [5, 6]);
  const [openSavings, closedSaving] = result.portfolio.savings.rows;
  assert.equal(openSavings.balance, '173.23');
  assert.equal(openSavings.lastActive, '2026-12-02');
  assert.deepEqual(openSavings.actions, ['withdrawal']);
  assert.equal(closedSaving.closed, true);
  assert.equal(closedSaving.closedDate, '2026-12-04');
  assert.deepEqual(closedSaving.actions, []);
  assert.ok(!JSON.stringify(result).includes('Restricted fixture'));
  native.set('/v1/savingsaccounts/5', '{"id":5,"clientId":9}');
  await assert.rejects(core.generalPortfolio(1, actor), { status: 502 });
});

test('client General keeps a scoped profile when native portfolio access is denied', async t => {
  t.mock.method(globalThis, 'fetch', (url) => {
    if (url.pathname === '/v1/clients/1') return new Response('{"id":1,"displayName":"Fixture client"}');
    assert.equal(url.pathname, '/v1/clients/1/accounts');
    return new Response(null, { status: 403 });
  });
  const core = createNativeClient('http://fineract-fixture.invalid/v1', 'fixture-a');
  const result = await core.generalPortfolio(1, { authorization: 'Basic fixture-actor' });
  assert.deepEqual(result.portfolio, {
    loans: { rows: [], restricted: true },
    savings: { rows: [], restricted: true },
  });
});

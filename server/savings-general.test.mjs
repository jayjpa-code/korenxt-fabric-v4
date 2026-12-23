import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeClient } from './fineract.mjs';

test('savings General reads the linked record with native actor and selects fields by native state', async t => {
  const active = `{
    "id": 7, "accountNo": "0007", "clientName": "Synthetic owner", "savingsProductName": "Sample savings",
    "currency": {"code": "PHP", "name": "Philippine Peso"}, "status": {"value": "Active"}, "subStatus": {"id": 0},
    "externalId": "fixture-identifier-1234567890", "timeline": {"activatedOnDate": [2026, 12, 2]},
    "nominalAnnualInterestRate": 0, "interestCompoundingPeriodType": {"value": "Daily"},
    "interestPostingPeriodType": {"value": "Monthly"}, "interestCalculationType": {"value": "Daily Balance"},
    "interestCalculationDaysInYearType": {"value": "365 Days"}, "onHoldFunds": 19.75,
    "summary": {"accountBalance": 90071992547409.93, "availableBalance": 90071992547390.18,
      "totalDeposits": 0, "totalWithdrawals": 22.31, "interestNotPosted": -0.03, "totalInterestEarned": 0},
    "charges": [{"name": "Internal fixture charge"}], "transactions": [], "officeId": 123
  }`;
  const pending = active.replace('"value": "Active"', '"value": "Submitted and pending approval", "submittedAndPendingApproval": true');
  let reply = active;
  const fetchMock = t.mock.method(globalThis, 'fetch', (url, { headers, method }) => {
    assert.equal(method, 'GET');
    assert.equal(url.search, '');
    assert.equal(headers['Fineract-Platform-TenantId'], 'fixture-bank');
    if (url.pathname === '/v1/clients/1') return new Response('{}');
    if (url.pathname === '/v1/clients/1/accounts') return new Response('{"savingsAccounts":[{"id":7}]}');
    assert.equal(url.pathname, '/v1/savingsaccounts/7');
    return headers.Authorization === 'Basic permitted' ? new Response(reply) : new Response(null, { status: 403 });
  });
  const core = createNativeClient('http://native-fixture.invalid/v1', 'fixture-bank');
  const permitted = { authorization: 'Basic permitted' };
  const record = await core.savingsGeneral(1, 7, permitted);
  assert.deepEqual(record.overview.map(({ value }) => value), ['90071992547409.93', '90071992547390.18']);
  assert.deepEqual(record.details.map(({ label, value }) => [label, value]), [
    ['External Id', 'fixture-identifier-1234567890'], ['Activated On', '2026-12-02'], ['Field Officer', 'Unassigned'],
    ['Currency', 'Philippine Peso [PHP]'], ['Nominal Interest Rate', '0'],
  ]);
  assert.deepEqual(record.performance.map(({ label, value }) => [label, value]), [['Total Interest Earned', '0']]);
  assert.deepEqual(record.summary.map(({ label }) => label), [
    'Total Withdrawals', 'Interest Earned', 'Overdraft Interest Not Posted', 'Interest Compounding Period',
    'Interest Posting Period', 'Interest Calculated Using', 'Days in Year', 'On Hold Funds',
  ]);
  assert.ok(!JSON.stringify(record).includes('Internal fixture charge'));
  assert.ok(!Object.hasOwn(record, 'officeId'));
  reply = pending;
  const submitted = await core.savingsGeneral(1, 7, permitted);
  assert.equal(submitted.overview, null);
  assert.equal(submitted.performance, null);
  assert.deepEqual(submitted.details.map(({ label }) => label), ['Field Officer', 'Balance']);
  assert.deepEqual(submitted.summary.map(({ label }) => label), ['External Id', 'Activated On', 'Currency']);
  await assert.rejects(core.savingsGeneral(1, 7, { authorization: 'Basic denied' }), { status: 403 });
  const beforeForeignAccount = fetchMock.mock.callCount();
  await assert.rejects(core.savingsGeneral(1, 8, permitted), { status: 404 });
  assert.equal(fetchMock.mock.callCount() - beforeForeignAccount, 2);
});

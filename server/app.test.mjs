import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createApp } from './index.mjs';

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return 'http://127.0.0.1:' + server.address().port;
}

async function signIn(base, credentials) {
  const response = await fetch(base + '/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

test('preview requires a session and resolves bank fixtures on the server', async t => {
  const base = await listen(t, await createApp({ bank: 'bank-b' }));
  assert.equal((await fetch(base + '/api/clients')).status, 401);
  assert.equal((await fetch(base + '/api/session', { headers: { Origin: 'http://other.test' } })).status, 403);

  const cookie = await signIn(base, {});
  const auth = { headers: { cookie } };
  const session = await (await fetch(base + '/api/session', auth)).json();
  assert.equal(session.mode, 'preview');
  assert.equal(session.profile.id, 'fabric-demo-b');
  assert.equal(Object.hasOwn(session.user, 'savingsActions'), false);
  assert.equal((await fetch(base + '/api/clients/1/savings/21/transactions/template?command=deposit', auth)).status, 405);
  assert.equal((await fetch(base + '/api/clients/1/savings/21/transactions/10', auth)).status, 405);
  assert.equal((await fetch(base + '/api/clients/1/loans/9?view=general', auth)).status, 405);
  assert.equal((await fetch(base + '/api/clients/1/savings/21/transactions?command=deposit', { ...auth, method: 'POST' })).status, 405);
  const { clients } = await (await fetch(base + '/api/clients?q=Nico', auth)).json();
  assert.equal(clients[0].displayName, 'Nico Lim');
  assert.equal((await fetch(base + '/api/clients/1/savings/21', auth)).status, 404);
  assert.equal((await fetch(base + '/api/clients', { ...auth, method: 'POST' })).status, 405);
  assert.equal((await fetch(base + '/api/session', { ...auth, method: 'DELETE' })).status, 204);
  assert.equal((await fetch(base + '/api/clients', auth)).status, 401);
});

test('connected view uses the native actor and preserves exact amounts and denials', async t => {
  const calls = [];
  const native = createServer((req, res) => {
    const path = req.url;
    calls.push(path);
    if (req.headers['fineract-platform-tenantid'] !== 'bank-test') return res.writeHead(400).end();
    if (path === '/v1/authentication') {
      return res.end(JSON.stringify({
        authenticated: true,
        username: 'qa-reader',
        roles: [{ name: 'Customer Service Officer' }],
        base64EncodedAuthenticationKey: 'native-auth-test-token',
      }));
    }
    if (req.headers.authorization !== 'Basic native-auth-test-token') return res.writeHead(401).end();

    const replies = {
      '/v1/clients/1': JSON.stringify({
        id: 1, displayName: 'Synthetic client', accountNo: '0001', officeName: 'Engineering branch',
        externalId: '0001-EXT', activationDate: [2026, 12, 2], groups: [{ id: 9, name: 'Fixture group' }],
        clientType: { id: 4, name: 'Fixture type' }, mobileNo: '000-0000', emailAddress: 'fixture@example.invalid',
        nativeOnlyUnmappedField: 'omit',
      }),
      '/v1/clients/1/accounts': '{"savingsAccounts":[{"id":7},{"id":9}],"loanAccounts":[{"id":9},{"id":10},{"id":11}]}',
      '/v1/savingsaccounts/7': '{"id":7,"savingsProductName":"Savings","currency":{"code":"PHP"},"summary":{"accountBalance":90071992547409.93}}',
      '/v1/savingsaccounts/7?associations=transactions': `{"id":7,"accountNo":"0007","currency":{"code":"PHP"},
        "summary":{"accountBalance":1.01},"transactions":[
          {"id":10,"date":[2026,12,2],"transactionType":{"value":"Deposit"},"currency":{"code":"PHP"},"amount":1.01},
          {"id":11,"accountId":7,"date":[2026,12,2],"transactionType":{"value":"Withdrawal","withdrawal":true},"reversed":true,
            "currency":{"code":"PHP","displayLabel":"Philippine Peso"},"amount":90071992547409.93,"runningBalance":90071992547410.01,
            "note":"Synthetic note","paymentDetailData":{"paymentType":{"name":"Cash"},"receiptNumber":"000044",
            "internalFixtureField":"omit"}}
        ]}`,
      '/v1/loans/10': `{"id":10,"loanProductName":"Loan","currency":{"code":"PHP","name":"Philippine Peso"},
        "status":{"value":"Active","active":true},"numberOfRepayments":6,"externalId":"FIXTURE-LOAN-10",
        "principal":90071992547409.93,"approvedPrincipal":90071992547409.93,"proposedPrincipal":90071992547409.93,
        "timeline":{"actualDisbursementDate":[2026,12,2],"expectedMaturityDate":[2027,6,2]},
        "summary":{"totalPrincipal":90071992547409.93,"totalOutstanding":90071992547410.03,"interestOutstanding":0.10},
        "internalFixtureField":"omit"}`,
      '/v1/loans/11': `{"id":11,"loanProductName":"Loan","currency":{"code":"PHP","name":"Philippine Peso"},
        "status":{"value":"Submitted and pending approval","pendingApproval":true},"proposedPrincipal":18000.000000,
        "approvedPrincipal":18000.000000,"principal":18000.000000,"timeline":{}}`,
    };
    if (path === '/v1/loans/9' || path === '/v1/clients/2'
      || path === '/v1/savingsaccounts/9' || path === '/v1/savingsaccounts/9?associations=transactions') {
      return res.writeHead(403).end();
    }
    if (!replies[path]) return res.writeHead(404).end();
    res.end(replies[path]);
  });
  const nativeUrl = await listen(t, native);
  const base = await listen(t, await createApp({ mode: 'connected', baseUrl: nativeUrl + '/v1', tenant: 'bank-test' }));
  const cookie = await signIn(base, { username: 'qa-reader', password: 'mock only' });
  const auth = { headers: { cookie } };
  const session = await (await fetch(base + '/api/session', auth)).json();
  assert.equal(session.user.role, 'Customer Service Officer');
  assert.equal(Object.hasOwn(session.user, 'authorization'), false);
  assert.deepEqual(session.user.savingsActions, []);
  assert.equal(session.user.savingsWritesEnabled, false);
  const detail = await (await fetch(base + '/api/clients/1', auth)).json();
  assert.equal(detail.savings[0].balance, '90071992547409.93');
  assert.equal(Object.hasOwn(detail, 'general'), false);
  assert.equal((await fetch(base + '/api/clients/1?view=general')).status, 401);
  assert.equal((await fetch(base + '/api/clients/2?view=general', auth)).status, 403);
  const general = await (await fetch(base + '/api/clients/1?view=general', auth)).json();
  assert.equal(general.client.officeName, 'Engineering branch');
  assert.deepEqual(general.general, {
    externalId: '0001-EXT', activationDate: '2026-12-02', staffName: null,
    groups: ['Fixture group'], clientType: 'Fixture type', mobileNo: '000-0000', emailAddress: 'fixture@example.invalid',
  });
  assert.equal(detail.restricted.loans, true);
  assert.equal((await fetch(base + '/api/clients/1/loans/9', auth)).status, 403);
  const loanView = id => base + `/api/clients/1/loans/${id}?view=general`;
  assert.equal((await fetch(loanView(10))).status, 401);
  assert.equal((await fetch(loanView(9), auth)).status, 403);
  assert.equal((await fetch(loanView(12), auth)).status, 404);
  assert.equal(calls.includes('/v1/loans/12'), false);
  const activeLoan = await (await fetch(loanView(10), auth)).json();
  assert.equal(activeLoan.status, 'Active');
  assert.deepEqual(activeLoan.performance.map(field => field.value), [6, '2027-06-02']);
  assert.deepEqual(activeLoan.summary.rows.map(row => row.label), ['Principal', 'Interest', 'Fees', 'Penalties', 'Total']);
  assert.equal(activeLoan.summary.rows[0].original, '90071992547409.93');
  assert.equal(activeLoan.summary.rows[1].outstanding, '0.10');
  assert.equal(activeLoan.summary.rows[4].outstanding, '90071992547410.03');
  assert.deepEqual(activeLoan.details.map(field => field.value), [
    '2026-12-02', 'Not Available', 'Unassigned', 'Philippine Peso PHP', 'FIXTURE-LOAN-10',
    '90071992547409.93', '90071992547409.93', '90071992547409.93',
  ]);
  assert.equal(Object.hasOwn(activeLoan, 'internalFixtureField'), false);
  const pendingLoan = await (await fetch(loanView(11), auth)).json();
  assert.equal(pendingLoan.summary, null);
  assert.deepEqual(pendingLoan.purpose.map(field => [field.label, field.value]), [
    ['Loan Purpose', 'Not Provided'], ['Proposed Amount', '18000.000000'], ['Arrears By', 'Not Provided'],
  ]);
  assert.equal(calls.some(path => path.startsWith('/v1/loans/') && path.includes('?')), false);
  assert.equal((await fetch(base + '/api/clients/1/savings/8', auth)).status, 404);
  assert.equal(calls.includes('/v1/savingsaccounts/8'), false);
  const { account } = await (await fetch(base + '/api/clients/1/savings/7', auth)).json();
  assert.deepEqual(account.transactions, [{ id: 10, date: '2026-12-02', type: 'Deposit', amount: '1.01' }]);
  const historyView = savings => `${base}/api/clients/1/savings/${savings}?view=transactions`;
  assert.equal((await fetch(historyView(7))).status, 401);
  assert.equal((await fetch(historyView(9), auth)).status, 403);
  assert.equal((await fetch(historyView(8), auth)).status, 404);
  assert.equal((await fetch(historyView(7) + '&associations=all', auth)).status, 400);
  const history = await (await fetch(historyView(7), auth)).json();
  assert.deepEqual(history.account.transactions, account.transactions);
  assert.deepEqual(history.history.map(({ id, debit, reversed, amount, runningBalance }) =>
    [id, debit, reversed, amount, runningBalance]), [
    [10, false, false, '1.01', null],
    [11, true, true, '90071992547409.93', '90071992547410.01'],
  ]);
  const transactionView = (client, savings, transaction) =>
    `${base}/api/clients/${client}/savings/${savings}/transactions/${transaction}`;
  assert.equal((await fetch(transactionView(1, 7, 11))).status, 401);
  assert.equal((await fetch(transactionView(1, 9, 11), auth)).status, 403);
  assert.equal((await fetch(transactionView(1, 8, 11), auth)).status, 404);
  assert.equal((await fetch(transactionView(1, 7, 42), auth)).status, 404);
  assert.equal((await fetch(transactionView(1, 7, 11) + '?associations=all', auth)).status, 400);
  const transaction = await (await fetch(transactionView(1, 7, 11), auth)).json();
  assert.deepEqual(transaction, {
    id: 11, accountNo: '0007', transactionType: 'Withdrawal', date: '2026-12-02', currency: 'PHP',
    currencyLabel: 'Philippine Peso', amount: '90071992547409.93', runningBalance: '90071992547410.01',
    reversed: true, reversal: false, note: 'Synthetic note',
    paymentDetails: { paymentType: 'Cash', accountNumber: null, checkNumber: null, routingCode: null,
      receiptNumber: '000044', bankNumber: null },
  });
  assert.ok(!calls.some(path => path.startsWith('/v1/savingsaccounts/7/transactions/')));
});

test('savings commands use native grants, linked scope and durable idempotency', async t => {
  const permissions = {
    admin: ['ALL_FUNCTIONS'],
    teller: ['READ_SAVINGSACCOUNT', 'DEPOSIT_SAVINGSACCOUNT', 'WITHDRAWAL_SAVINGSACCOUNT'],
    deposit: ['DEPOSIT_SAVINGSACCOUNT'],
    reader: ['READ_SAVINGSACCOUNT'],
    revoked: ['DEPOSIT_SAVINGSACCOUNT'],
  };
  const calls = [];
  const accepted = new Map();
  let accountReadRevoked = false;
  const native = createServer(async (req, res) => {
    const { method, url } = req;
    const actor = Buffer.from(req.headers.authorization?.replace(/^Basic /, '') ?? '', 'base64').toString().split(':', 1)[0];
    const idempotencyKey = req.headers['idempotency-key'];
    const call = { method, url, actor, idempotencyKey };
    calls.push(call);
    assert.equal(req.headers['fineract-platform-tenantid'], 'bank-test');
    if (url === '/v1/authentication') {
      const { username, password } = await readMockJson(req);
      const userId = Object.keys(permissions).indexOf(username) + 1;
      return res.end(JSON.stringify({
        authenticated: true, username, userId, permissions: permissions[username],
        base64EncodedAuthenticationKey: Buffer.from(`${username}:${password}`).toString('base64'),
      }));
    }
    if (!Object.hasOwn(permissions, actor)) return res.writeHead(401).end();

    const data = {
      '/v1/clients/1': { id: 1, displayName: 'Synthetic client' },
      '/v1/clients/1/accounts': { savingsAccounts: [{ id: 7 }, { id: 8 }] },
      '/v1/savingsaccounts/7/transactions/template': {
        date: [2026, 12, 2], currency: { code: 'PHP' }, paymentTypeOptions: [{ id: 1, name: 'Cash', cash: true }],
      },
      '/v1/savingsaccounts/7': { id: 7 },
      '/v1/savingsaccounts/8/transactions/template': { date: null, currency: {}, paymentTypeOptions: [] },
      '/v1/savingsaccounts/7?associations=transactions': {
        id: 7, currency: { code: 'PHP' }, summary: { accountBalance: '90071992547419.93' },
        transactions: [{
          id: 81, date: [2026, 12, 2], transactionType: { value: 'Deposit' }, amount: '90071992547409.93',
          paymentDetailData: { paymentType: { id: 4 }, accountNumber: 'private synthetic payment reference' },
        }],
      },
    };
    if (method === 'GET' && url === '/v1/savingsaccounts/7' && accountReadRevoked) return res.writeHead(403).end();
    if (method === 'GET' && data[url]) return res.end(JSON.stringify(data[url]));
    if (method !== 'POST' || !/^\/v1\/savingsaccounts\/7\/transactions\?command=(deposit|withdrawal)$/.test(url)) {
      return res.writeHead(404).end();
    }

    const body = await readMockJson(req);
    call.body = body;
    if (actor === 'revoked') return res.writeHead(403).end();
    if (body.transactionAmount === '56.00') return res.writeHead(425).end();
    if (body.transactionAmount === '57.00') return res.writeHead(403).end(JSON.stringify({
      userMessageGlobalisationCode: 'validation.msg.domain.rule.violation',
      errors: [{ userMessageGlobalisationCode: 'error.msg.maker.checker.duplicate.pending.submission' }],
    }));
    if (body.transactionAmount === '58.00') return res.writeHead(400).end();
    if (body.transactionAmount === '59.00') return res.writeHead(409).end();
    if (body.transactionAmount === '60.00') return res.writeHead(500).end();
    if (body.transactionAmount === '61.00') return res.end('unreadable');
    if (body.transactionAmount === '62.00') return req.socket.destroy();
    if (body.transactionAmount === '63.00') return res.end('{}');
    if (!accepted.has(idempotencyKey)) {
      accepted.set(idempotencyKey, url.endsWith('withdrawal')
        ? { commandId: 92, resourceId: 81, rollbackTransaction: true }
        : { resourceId: 81, officeId: 15 });
    }
    return res.end(JSON.stringify(accepted.get(idempotencyKey)));
  });
  const nativeUrl = await listen(t, native);
  const temporary = await mkdtemp(join(tmpdir(), 'fabric-app-intents-'));
  const applications = [];
  t.after(async () => {
    await Promise.all(applications.map(server => new Promise(resolve => server.close(resolve))));
    await rm(temporary, { recursive: true, force: true });
  });
  async function bankApp(name) {
    const server = await createApp({
      mode: 'connected', baseUrl: nativeUrl + '/v1', tenant: 'bank-test',
      savingsIntentPath: name && join(temporary, name + '.sqlite'),
      savingsIntentKey: name && 'B1'.repeat(32),
    });
    applications.push(server);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  }
  const base = await bankApp('main');
  const authenticate = (username, origin = base) => signIn(origin, { username, password: 'test fixture only' });
  const [admin, teller, deposit, reader, revoked] = await Promise.all(Object.keys(permissions).map(username => authenticate(username)));
  const actions = async cookie => (await (await fetch(base + '/api/session', { headers: { cookie } })).json()).user;
  assert.deepEqual((await actions(admin)).savingsActions, ['deposit', 'withdrawal']);
  assert.deepEqual((await actions(teller)).savingsActions, ['deposit', 'withdrawal']);
  assert.deepEqual((await actions(deposit)).savingsActions, ['deposit']);
  assert.deepEqual((await actions(reader)).savingsActions, []);
  assert.equal(Object.hasOwn(await actions(teller), 'permissions'), false);

  const route = account => `/api/clients/1/savings/${account}/transactions`;
  const template = (command, cookie = teller, account = 7) => fetch(`${base}${route(account)}/template?command=${command}`, { headers: { cookie } });
  const input = { transactionDate: '2026-12-02', transactionAmount: '42.00', paymentTypeId: 1, note: 'Synthetic deposit' };
  const key = '7a4d7bb8-72f0-4957-b9b3-a41f169acdf9';
  const post = ({
    cookie = teller, command = 'deposit', account = 7, target = base, origin = target, idempotencyKey = key, body = input,
  } = {}) => (
    fetch(`${target}${route(account)}?command=${command}`, {
      method: 'POST',
      headers: { cookie, ...(origin && { Origin: origin }), 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(body),
    })
  );
  const writeCalls = () => calls.filter(call => call.method === 'POST' && call.url.includes('/transactions?'));

  assert.deepEqual(await (await template('deposit')).json(), {
    transactionDate: '2026-12-02', currency: 'PHP', paymentTypeOptions: [{ id: 1, name: 'Cash' }],
  });
  assert.deepEqual(await (await template('withdrawal', teller, 8)).json(), {
    transactionDate: null, currency: null, paymentTypeOptions: [],
  });
  assert.equal((await template('deposit', reader)).status, 403);
  assert.equal((await template('withdrawal', deposit)).status, 403);
  assert.equal((await template('deposit', teller, 99)).status, 404);
  assert.equal(calls.some(call => call.url.includes('/savingsaccounts/99')), false);

  assert.equal((await post({ cookie: '' })).status, 401);
  assert.equal((await post({ origin: '' })).status, 403);
  assert.equal((await post({ origin: 'https://other.test' })).status, 403);
  assert.equal((await post({ cookie: reader })).status, 403);
  assert.equal((await post({ cookie: deposit, command: 'withdrawal' })).status, 403);
  assert.equal((await post({ command: 'undo' })).status, 400);
  assert.equal((await post({ command: 'deposit&command=withdrawal' })).status, 400);
  assert.equal((await post({ account: 99 })).status, 404);
  assert.equal((await post({ idempotencyKey: '' })).status, 400);
  for (const invalid of [
    { transactionDate: '2026-02-30' }, { transactionAmount: 42 }, { transactionAmount: '1e6' },
    { transactionAmount: '0.00' }, { paymentTypeId: undefined }, { receiptNumber: 'x'.repeat(51) },
    { locale: 'anything' },
  ]) {
    assert.equal((await post({ body: { ...input, ...invalid } })).status, 400);
  }
  assert.deepEqual(writeCalls(), []);

  const exactBody = {
    ...input, transactionAmount: '90071992547409.93', accountNumber: '0001', checkNumber: '0002',
    routingCode: '0003', receiptNumber: '0004', bankNumber: '0005',
  };
  assert.deepEqual(await (await post({ body: exactBody })).json(), { resourceId: 81, commandId: null });
  assert.deepEqual(await (await post({ body: exactBody })).json(), { resourceId: 81, commandId: null });
  assert.equal(accepted.size, 1);
  assert.deepEqual(writeCalls()[0], {
    method: 'POST', url: '/v1/savingsaccounts/7/transactions?command=deposit', actor: 'teller',
    idempotencyKey: key, body: { ...exactBody, locale: 'en', dateFormat: 'yyyy-MM-dd' },
  });
  assert.equal(writeCalls().length, 1);
  assert.equal((await post({ body: { ...exactBody, transactionAmount: '90071992547409.94' } })).status, 409);
  assert.equal((await post({ body: exactBody, cookie: deposit })).status, 409);
  assert.equal((await post({ body: exactBody, command: 'withdrawal' })).status, 409);
  const tellerGrants = permissions.teller;
  permissions.teller = ['READ_SAVINGSACCOUNT'];
  const deniedReplay = await post({ body: exactBody });
  assert.equal(deniedReplay.status, 403);
  assert.equal(Object.hasOwn(await deniedReplay.json(), 'resourceId'), false);
  permissions.teller = tellerGrants;
  accountReadRevoked = true;
  const deniedReadback = await post({ body: exactBody });
  assert.equal(deniedReadback.status, 403);
  assert.equal(Object.hasOwn(await deniedReadback.json(), 'resourceId'), false);
  accountReadRevoked = false;
  assert.equal(writeCalls().length, 1);
  const readback = await (await fetch(`${base}/api/clients/1/savings/7`, { headers: { cookie: teller } })).json();
  assert.deepEqual(readback.account.transactions, [{ id: 81, date: '2026-12-02', type: 'Deposit', amount: exactBody.transactionAmount, paymentTypeId: 4 }]);

  const denied = await post({ cookie: revoked, idempotencyKey: randomUUID() });
  assert.equal(denied.status, 403);
  assert.match((await denied.json()).message, /Fineract refused/);

  const withdrawalKey = '1e21315d-8376-4244-9438-93dbdcc1890c';
  const pending = await post({ command: 'withdrawal', idempotencyKey: withdrawalKey });
  assert.deepEqual(await pending.json(), { resourceId: null, commandId: 92 });
  const count = writeCalls().length;
  assert.equal((await post({ idempotencyKey: randomUUID() })).status, 409);
  assert.deepEqual(await (await post({ command: 'withdrawal', idempotencyKey: withdrawalKey })).json(), { resourceId: null, commandId: 92 });
  assert.equal(writeCalls().length, count);

  for (const [amount, status] of [['56.00', 409], ['57.00', 409], ['58.00', 400], ['59.00', 409], ['60.00', 502], ['61.00', 502], ['62.00', 503], ['63.00', 502]]) {
    const target = await bankApp('case-' + amount);
    const cookie = await authenticate('teller', target);
    const prior = writeCalls().length;
    const attempt = { target, cookie, idempotencyKey: randomUUID(), body: { ...input, transactionAmount: amount } };
    const rejected = await post(attempt);
    assert.equal(rejected.status, status);
    assert.match((await rejected.json()).message, status === 400 ? /rejected/ : /Reconcile the account activity or pending approvals/);
    assert.equal(writeCalls().length, prior + 1, 'the gateway never resubmits the command automatically');
    assert.equal((await post(attempt)).status, 409);
    assert.equal(writeCalls().length, prior + 1);
    if (status !== 400) {
      assert.equal((await post({ ...attempt, idempotencyKey: randomUUID() })).status, 409);
      assert.equal(writeCalls().length, prior + 1);
    }
  }

  const unconfigured = await bankApp();
  const unconfiguredCookie = await authenticate('teller', unconfigured);
  const prior = writeCalls().length;
  assert.equal((await post({ target: unconfigured, cookie: unconfiguredCookie })).status, 503);
  assert.equal(writeCalls().length, prior);
});

async function readMockJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

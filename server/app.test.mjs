import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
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
      '/v1/clients/1/accounts': '{"savingsAccounts":[{"id":7}],"loanAccounts":[{"id":9}]}',
      '/v1/savingsaccounts/7': '{"id":7,"savingsProductName":"Savings","currency":{"code":"PHP"},"summary":{"accountBalance":90071992547409.93}}',
      '/v1/savingsaccounts/7?associations=transactions': '{"id":7,"currency":{"code":"PHP"},"summary":{"accountBalance":1.01},"transactions":[{"id":10,"date":[2026,12,2],"transactionType":{"value":"Deposit"},"amount":1.01}]}',
    };
    if (path === '/v1/loans/9' || path === '/v1/clients/2') return res.writeHead(403).end();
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
  assert.equal((await fetch(base + '/api/clients/1/savings/8', auth)).status, 404);
  assert.equal(calls.includes('/v1/savingsaccounts/8'), false);
  const { account } = await (await fetch(base + '/api/clients/1/savings/7', auth)).json();
  assert.deepEqual(account.transactions, [{ id: 10, date: '2026-12-02', type: 'Deposit', amount: '1.01' }]);
});

test('savings commands use native templates, actor grants, ownership, and upstream idempotency', async t => {
  const permissions = {
    admin: ['ALL_FUNCTIONS'],
    teller: ['READ_SAVINGSACCOUNT', 'DEPOSIT_SAVINGSACCOUNT', 'WITHDRAWAL_SAVINGSACCOUNT'],
    deposit: ['DEPOSIT_SAVINGSACCOUNT'],
    reader: ['READ_SAVINGSACCOUNT'],
    revoked: ['DEPOSIT_SAVINGSACCOUNT'],
  };
  const calls = [];
  const accepted = new Map();
  const native = createServer(async (req, res) => {
    const { method, url } = req;
    const actor = req.headers.authorization?.replace(/^Basic /, '');
    const idempotencyKey = req.headers['idempotency-key'];
    const call = { method, url, actor, idempotencyKey };
    calls.push(call);
    assert.equal(req.headers['fineract-platform-tenantid'], 'bank-test');
    if (url === '/v1/authentication') {
      const { username } = await readMockJson(req);
      return res.end(JSON.stringify({ authenticated: true, username, permissions: permissions[username], base64EncodedAuthenticationKey: username }));
    }
    if (!Object.hasOwn(permissions, actor)) return res.writeHead(401).end();

    const data = {
      '/v1/clients/1': { id: 1, displayName: 'Synthetic client' },
      '/v1/clients/1/accounts': { savingsAccounts: [{ id: 7 }, { id: 8 }] },
      '/v1/savingsaccounts/7/transactions/template': {
        date: [2026, 12, 2], currency: { code: 'PHP' }, paymentTypeOptions: [{ id: 1, name: 'Cash', cash: true }],
      },
      '/v1/savingsaccounts/8/transactions/template': { date: null, currency: {}, paymentTypeOptions: [] },
      '/v1/savingsaccounts/7?associations=transactions': {
        id: 7, currency: { code: 'PHP' }, summary: { accountBalance: '90071992547419.93' },
        transactions: [{
          id: 81, date: [2026, 12, 2], transactionType: { value: 'Deposit' }, amount: '90071992547409.93',
          paymentDetailData: { paymentType: { id: 4 }, accountNumber: 'private synthetic payment reference' },
        }],
      },
    };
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
  const base = await listen(t, await createApp({ mode: 'connected', baseUrl: nativeUrl + '/v1', tenant: 'bank-test' }));
  const authenticate = username => signIn(base, { username, password: 'test fixture only' });
  const [admin, teller, deposit, reader, revoked] = await Promise.all(Object.keys(permissions).map(authenticate));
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
  const post = ({ cookie = teller, command = 'deposit', account = 7, origin = base, idempotencyKey = key, body = input } = {}) => (
    fetch(`${base}${route(account)}?command=${command}`, {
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
  assert.equal(writeCalls()[1].idempotencyKey, key);
  const readback = await (await fetch(`${base}/api/clients/1/savings/7`, { headers: { cookie: teller } })).json();
  assert.deepEqual(readback.account.transactions, [{ id: 81, date: '2026-12-02', type: 'Deposit', amount: exactBody.transactionAmount, paymentTypeId: 4 }]);

  const withdrawalKey = '1e21315d-8376-4244-9438-93dbdcc1890c';
  const pending = await post({ command: 'withdrawal', idempotencyKey: withdrawalKey });
  assert.deepEqual(await pending.json(), { resourceId: null, commandId: 92 });
  const denied = await post({ cookie: revoked, idempotencyKey: randomUUID() });
  assert.equal(denied.status, 403);
  assert.match((await denied.json()).message, /Fineract refused/);

  for (const [amount, status] of [['56.00', 409], ['57.00', 409], ['58.00', 400], ['59.00', 409], ['60.00', 502], ['61.00', 502], ['62.00', 503], ['63.00', 502]]) {
    const prior = writeCalls().length;
    const rejected = await post({ idempotencyKey: randomUUID(), body: { ...input, transactionAmount: amount } });
    assert.equal(rejected.status, status);
    assert.match((await rejected.json()).message, status === 400 ? /rejected/ : /Reconcile the account activity or pending approvals/);
    assert.equal(writeCalls().length, prior + 1, 'the gateway never resubmits the command automatically');
  }
});

async function readMockJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

import assert from 'node:assert/strict';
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
      '/v1/clients/1': '{"id":1,"displayName":"Synthetic client","accountNo":"0001"}',
      '/v1/clients/1/accounts': '{"savingsAccounts":[{"id":7}],"loanAccounts":[{"id":9}]}',
      '/v1/savingsaccounts/7': '{"id":7,"savingsProductName":"Savings","currency":{"code":"PHP"},"summary":{"accountBalance":90071992547409.93}}',
      '/v1/savingsaccounts/7?associations=transactions': '{"id":7,"currency":{"code":"PHP"},"summary":{"accountBalance":1.01},"transactions":[{"id":10,"date":[2026,12,2],"transactionType":{"value":"Deposit"},"amount":1.01}]}',
    };
    if (path === '/v1/loans/9') return res.writeHead(403).end();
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
  const detail = await (await fetch(base + '/api/clients/1', auth)).json();
  assert.equal(detail.savings[0].balance, '90071992547409.93');
  assert.equal(detail.restricted.loans, true);
  assert.equal((await fetch(base + '/api/clients/1/loans/9', auth)).status, 403);
  assert.equal((await fetch(base + '/api/clients/1/savings/8', auth)).status, 404);
  assert.equal(calls.includes('/v1/savingsaccounts/8'), false);
  const { account } = await (await fetch(base + '/api/clients/1/savings/7', auth)).json();
  assert.deepEqual(account.transactions, [{ id: 10, date: '2026-12-02', type: 'Deposit', amount: '1.01' }]);
});

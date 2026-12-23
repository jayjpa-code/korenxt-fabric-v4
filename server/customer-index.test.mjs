import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { test } from 'node:test';
import { createCustomerApp } from './customer-index.mjs';

const origin = 'http://fabon-a.localhost:47008';
const otherOrigin = 'http://fabon-b.localhost:47018';
const bankAPeer = 'http://fabon-bff:8080';
const bankBPeer = 'http://fabon-b-bff:8080';
const fingerprint = '85dfb31a-d1e5-4e44-ad4d-abdbddecc077';
const auth = '/api/v1/authentication/';
const profile = '/api/v1/user/profile';
const session = 'access_token=customer-a';
const refresh = 'refresh_token=customer-a-refresh';
const accessOptions = 'Path=/api/v1; HttpOnly; SameSite=Strict';
const refreshOptions = 'Path=/api/v1/authentication; HttpOnly; SameSite=Strict';

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return server.address().port;
}

function send(port, path, { method = 'GET', headers, body, browserOrigin = origin } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers: {
      Host: new URL(browserOrigin).host,
      'X-Device-Fingerprint': fingerprint,
      ...(method === 'POST' ? { Origin: browserOrigin } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    } }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function recordingBff(t, respond, bffOrigin = bankAPeer) {
  const calls = [];
  const port = await listen(t, createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const call = { path: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString() };
    calls.push(call);
    respond(call, res);
  }));
  return {
    calls,
    bffOrigin,
    fetchBff(url, options) {
      assert.equal(url.origin, bffOrigin);
      return fetch(new URL(url.pathname, `http://127.0.0.1:${port}`), options);
    },
  };
}

function json(res, status, payload) {
  return res.writeHead(status, { 'Content-Type': 'application/json' }).end(payload);
}

test('the gateway limits customer browser origin, methods, paths, auth fields and staff separation', async t => {
  const { calls, bffOrigin, fetchBff } = await recordingBff(t, (_, res) => res.writeHead(500).end());
  const port = await listen(t, await createCustomerApp({ origin, bffOrigin, fetchBff, build: 'candidate-test' }));
  const health = await send(port, '/healthz');
  assert.deepEqual(JSON.parse(health.body), { status: 'ok', channel: 'customer', build: 'candidate-test' });
  assert.equal(health.headers['cache-control'], 'no-store');
  assert.equal((await send(port, profile, { headers: { Host: '127.0.0.1:47000' } })).status, 403);
  assert.equal((await send(port, profile, { headers: { Origin: 'http://127.0.0.1:47000' } })).status, 403);
  assert.equal((await send(port, profile, { headers: { 'X-Device-Fingerprint': '' } })).status, 400);
  for (const path of ['/api/session', '/index.html', '/api/v1/savings/4?size=1', '/api/v1/loans/04',
    '/api/v1/savings/4/statements', '/api/v1/authentication/register', '/api/v1/transfers', '/api/v1/clients']) {
    assert.equal((await send(port, path)).status, 404, path);
  }
  assert.equal((await send(port, auth + 'login')).status, 405);
  assert.equal((await send(port, '/api/v1/savings/4/transactions', { method: 'POST' })).status, 405);
  assert.equal((await send(port, auth + 'login', {
    method: 'POST', headers: { Origin: '' }, body: '{"email":"customer@example.invalid","password":"fixture"}',
  })).status, 403);
  assert.equal((await send(port, auth + 'login', {
    method: 'POST', body: '{"email":"customer@example.invalid","password":"fixture","tenant":"other"}',
  })).status, 400);
  assert.equal((await send(port, auth + 'logout', { method: 'POST', body: '{}' })).status, 400);
  assert.equal(calls.length, 0);
});

test('customer OTP, original-cookie policy, scoped reads, refresh, and logout preserve BFF authority', async t => {
  let signedIn = false;
  const { calls, bffOrigin, fetchBff } = await recordingBff(t, (call, res) => {
    if (call.path === auth + 'login') return json(res, 200, '{"challengeToken":"fixture-challenge","sentTo":"c***@example.invalid"}');
    if (call.path === auth + '2fa') {
      if (JSON.parse(call.body).token !== '482011') return json(res, 401, '{"code":"OTP_INVALID"}');
      signedIn = true;
      res.setHeader('Set-Cookie', [`${session}; ${accessOptions}`, `${refresh}; ${refreshOptions}`]);
      return json(res, 200, '{"expiresAt":"2027-01-01T00:00:00Z"}');
    }
    if (call.path === auth + 'refresh' && signedIn && call.headers.cookie === refresh) {
      res.setHeader('Set-Cookie', [`${session}; ${accessOptions}`, `${refresh}; ${refreshOptions}`]);
      return json(res, 200, '{"expiresAt":"2027-01-01T00:00:00Z"}');
    }
    if (!signedIn || !call.headers.cookie?.split('; ').includes(session)) return json(res, 401, '{"code":"SESSION_REQUIRED"}');
    if (call.path === auth + 'logout') {
      signedIn = false;
      return res.writeHead(204, { 'Set-Cookie': [
        `access_token=; Max-Age=0; ${accessOptions}`, `refresh_token=; Max-Age=0; ${refreshOptions}`,
      ] }).end();
    }
    if (call.path === profile) return json(res, 200, '{"displayName":"Synthetic A","maskedEmail":"c***@example.invalid"}');
    if (call.path === '/api/v1/savings/4') return json(res, 200, '{"balance":90071992547409.9300,"availableBalance":null,"currency":"PHP"}');
    if (call.path === '/api/v1/savings/5/transactions') return json(res, 403, '{"code":"OWNERSHIP_DENIED"}');
    return res.writeHead(404).end();
  });
  const port = await listen(t, await createCustomerApp({ origin, bffOrigin, fetchBff }));
  const staff = { Cookie: 'fabric_session=staff-fixture', Authorization: 'Basic staff-fixture',
    'Fineract-Platform-TenantId': 'other-bank', 'X-Authenticated-User': 'staff', 'X-Forwarded-For': '198.51.100.1' };
  const staffAttempt = await send(port, profile, { headers: staff });
  assert.equal(staffAttempt.status, 401);
  const forwarded = calls[0].headers;
  for (const header of ['cookie', 'authorization', 'fineract-platform-tenantid', 'x-authenticated-user', 'x-forwarded-for']) {
    assert.equal(forwarded[header], undefined);
  }
  assert.equal(forwarded['x-device-fingerprint'], fingerprint);
  const login = await send(port, auth + 'login', { method: 'POST', headers: { Cookie: session },
    body: '{"email":"customer@example.invalid","password":"fixture"}' });
  assert.equal(JSON.parse(login.body).challengeToken, 'fixture-challenge');
  assert.equal(calls.at(-1).headers.cookie, undefined);
  const verify = token => send(port, auth + '2fa', { method: 'POST', body: JSON.stringify({ challengeToken: 'fixture-challenge', token }) });
  assert.equal((await verify('111111')).status, 401);
  const verified = await verify('482011');
  assert.equal(verified.status, 200);
  assert.deepEqual(verified.headers['set-cookie'], [`${session}; ${accessOptions}`, `${refresh}; ${refreshOptions}`]);
  const authHeaders = { ...staff, Cookie: `${session}; ${refresh}; fabric_session=staff-fixture` };
  assert.equal((await send(port, profile, { headers: authHeaders })).status, 200);
  assert.equal(calls.at(-1).headers.cookie, session);
  const own = await send(port, '/api/v1/savings/4', { headers: authHeaders });
  assert.equal(own.body, '{"balance":90071992547409.9300,"availableBalance":null,"currency":"PHP"}');
  const foreign = await send(port, '/api/v1/savings/5/transactions', { headers: authHeaders });
  assert.equal(foreign.status, 403);
  assert.equal(JSON.parse(foreign.body).code, 'OWNERSHIP_DENIED');
  const refreshed = await send(port, auth + 'refresh', { method: 'POST', headers: { Cookie: refresh } });
  assert.equal(refreshed.status, 200);
  assert.deepEqual(refreshed.headers['set-cookie'], [`${session}; ${accessOptions}`, `${refresh}; ${refreshOptions}`]);
  const logout = await send(port, auth + 'logout', { method: 'POST', headers: authHeaders });
  assert.equal(logout.status, 204);
  assert.deepEqual(logout.headers['set-cookie'], [
    `access_token=; Max-Age=0; ${accessOptions}`, `refresh_token=; Max-Age=0; ${refreshOptions}`,
  ]);
  assert.equal((await send(port, profile, { headers: authHeaders })).status, 401);
});

test('response cookies retain upstream attributes and require Secure on HTTPS', async t => {
  let cookie = `${session}; ${accessOptions}; Secure`;
  const { bffOrigin, fetchBff } = await recordingBff(t, (_, res) => res.writeHead(204, { 'Set-Cookie': cookie }).end());
  const tlsOrigin = origin.replace('http:', 'https:');
  const [httpPort, tlsPort] = await Promise.all([
    createCustomerApp({ origin, bffOrigin, fetchBff }).then(app => listen(t, app)),
    createCustomerApp({ origin: tlsOrigin, bffOrigin, fetchBff }).then(app => listen(t, app)),
  ]);
  const throughHttp = () => send(httpPort, auth + 'refresh', { method: 'POST' });
  const throughTls = () => send(tlsPort, auth + 'refresh', { method: 'POST', browserOrigin: tlsOrigin });
  const secure = await Promise.all([throughHttp(), throughTls()]);
  for (const response of secure) assert.deepEqual(response.headers['set-cookie'], [cookie]);

  cookie = `${session}; ${accessOptions}`;
  const [local, missingSecure] = await Promise.all([throughHttp(), throughTls()]);
  assert.deepEqual(local.headers['set-cookie'], [cookie]);
  assert.equal(missingSecure.status, 502);
  assert.equal(missingSecure.headers['set-cookie'], undefined);

  cookie += '; Domain=fabon-a.localhost';
  const sharedDomain = await throughHttp();
  assert.equal(sharedDomain.status, 502);
  assert.equal(sharedDomain.headers['set-cookie'], undefined);
});

test('each exact customer host requires the assigned peer before opening the server', async () => {
  await assert.rejects(createCustomerApp({ origin, bffOrigin: bankBPeer }), /private customer BFF assigned/);
  await assert.rejects(createCustomerApp({ origin: otherOrigin, bffOrigin: bankAPeer }), /private customer BFF assigned/);
  await assert.rejects(createCustomerApp({ origin, bffOrigin: 'http://127.0.0.1:8080' }), /private customer BFF assigned/);
  await assert.rejects(createCustomerApp({ origin: otherOrigin, bffOrigin: bankBPeer + '/' }), /private customer BFF assigned/);
  await assert.rejects(createCustomerApp({ origin: 'http://fabon-b.localhost:47008', bffOrigin: bankBPeer }), /approved customer review host and port/);
  await assert.rejects(createCustomerApp({ origin: 'http://127.0.0.1:47000', bffOrigin: bankAPeer }), /approved customer review host and port/);
});

test('Bank A and B use separate profile, tenant and session boundaries', async t => {
  async function bank(browserOrigin, peer, suffix) {
    const ownSession = `access_token=bank-${suffix}`;
    const ownRefresh = `refresh_token=bank-${suffix}-refresh`;
    const fixture = await recordingBff(t, (call, res) => {
      if (call.path === auth + '2fa') {
        res.setHeader('Set-Cookie', [`${ownSession}; ${accessOptions}`, `${ownRefresh}; ${refreshOptions}`]);
        return json(res, 200, '{"expiresAt":"2027-01-01T00:00:00Z"}');
      }
      if (call.path === profile && call.headers.cookie === ownSession) {
        return json(res, 200, JSON.stringify({ displayName: `Customer ${suffix.toUpperCase()}` }));
      }
      return json(res, 401, '{"code":"SESSION_REQUIRED"}');
    }, peer);
    const { bffOrigin, fetchBff } = fixture;
    const port = await listen(t, await createCustomerApp({ origin: browserOrigin, bffOrigin, fetchBff }));
    return {
      ownSession, ownRefresh, calls: fixture.calls,
      send: (path, options) => send(port, path, { browserOrigin, ...options }),
    };
  }
  const [a, b] = await Promise.all([bank(origin, bankAPeer, 'a'), bank(otherOrigin, bankBPeer, 'b')]);
  const branding = await Promise.all([a.send('/fabric/customer-profile'), b.send('/fabric/customer-profile')]);
  const bankA = JSON.parse(branding[0].body).bank;
  const bankB = JSON.parse(branding[1].body).bank;
  assert.deepEqual([bankA.id, bankA.name, bankA.appearance.primary], ['fabric-demo-a', 'Fabric Demo Bank A', '#0D493B']);
  assert.deepEqual([bankB.id, bankB.name, bankB.appearance.primary], ['fabric-demo-b', 'Fabric Demo Bank B', '#22599C']);
  for (const bankProfile of [bankA, bankB]) {
    assert.deepEqual([bankProfile.locale, bankProfile.currency, bankProfile.timeZone], ['en-PH', 'PHP', 'Asia/Manila']);
  }
  assert.equal((await a.send('/fabric/customer-profile?bank=bank-b')).status, 404);
  assert.equal((await b.send('/fabric/customer-profile', { headers: { Host: new URL(origin).host } })).status, 403);
  assert.equal((await b.send(auth + 'refresh', { method: 'POST', headers: { Origin: origin } })).status, 403);
  assert.equal(a.calls.length + b.calls.length, 0);

  const verify = bank => bank.send(auth + '2fa', { method: 'POST', body: '{"challengeToken":"fixture","token":"482011"}' });
  const verified = await Promise.all([verify(a), verify(b)]);
  for (const [index, bank] of [a, b].entries()) {
    assert.equal(verified[index].status, 200);
    assert.deepEqual(verified[index].headers['set-cookie'], [`${bank.ownSession}; ${accessOptions}`, `${bank.ownRefresh}; ${refreshOptions}`]);
  }

  const otherBankHeaders = {
    Authorization: 'Basic staff-fixture', Forwarded: `host=${new URL(origin).host};proto=http`,
    'X-Forwarded-Host': new URL(origin).host, 'Fineract-Platform-TenantId': 'bank-a', 'X-Bank': 'bank-a',
    'X-Authenticated-User': 'Customer A', 'X-Tenant-ID': 'bank-a',
  };
  const [ownA, ownB, foreignA, foreignB] = await Promise.all([
    a.send(profile, { headers: { Cookie: a.ownSession } }),
    b.send(profile, { headers: { ...otherBankHeaders, Cookie: `${b.ownSession}; ${b.ownRefresh}; fabric_session=staff-fixture` } }),
    a.send(profile, { headers: { Cookie: b.ownSession } }),
    b.send(profile, { headers: { Cookie: a.ownSession } }),
  ]);
  assert.deepEqual([ownA.status, ownB.status, foreignA.status, foreignB.status], [200, 200, 401, 401]);
  assert.deepEqual([JSON.parse(ownA.body).displayName, JSON.parse(ownB.body).displayName], ['Customer A', 'Customer B']);
  const ownBRead = b.calls.find(call => call.path === profile && call.headers.cookie === b.ownSession);
  assert.ok(ownBRead);
  for (const header of Object.keys(otherBankHeaders)) assert.equal(ownBRead.headers[header.toLowerCase()], undefined);
});

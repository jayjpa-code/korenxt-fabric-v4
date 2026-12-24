import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { openSavingsIntents } from './savings-intents.mjs';

const secret = 'A1'.repeat(32);
const existingIntent = {
  bank: 'synthetic-bank',
  tenant: 'synthetic-tenant',
  actorId: 9,
  clientId: 3,
  accountId: 4,
  command: 'deposit',
  body: { transactionAmount: '90071992547409.93', transactionDate: '2026-12-23', note: 'synthetic reference only' },
  idempotencyKey: '7a4d7bb8-72f0-4957-b9b3-a41f169acdf9',
};
const secondKey = 'ce348642-6fe4-4bde-87ed-7d50eda87930';
const result = { resourceId: 3, commandId: null };
const authorize = async () => {};

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'fabric-savings-intents-'));
  const opened = [];
  t.after(async () => {
    for (const store of opened) store.close();
    await rm(directory, { recursive: true, force: true });
  });
  const path = join(directory, 'intents.sqlite');
  const open = () => {
    const store = openSavingsIntents(path, secret);
    opened.push(store);
    return store;
  };
  return { path, open };
}

test('atomically reserves a key and an unresolved account across store instances', async t => {
  const { open } = await fixture(t);
  const first = open();
  const second = open();
  const { promise, resolve } = Promise.withResolvers();
  let calls = 0;
  const dispatch = () => { calls++; return promise; };

  const pending = first.submit(existingIntent, dispatch, authorize);
  await assert.rejects(first.submit(existingIntent, dispatch, authorize), /still in progress/);
  await assert.rejects(second.submit(existingIntent, dispatch, authorize), /requires reconciliation/);
  await assert.rejects(second.submit({ ...existingIntent, idempotencyKey: secondKey }, dispatch, authorize), /unresolved savings intent/);
  assert.equal(calls, 1);
  resolve(result);
  assert.deepEqual(await pending, result);
  assert.deepEqual(await second.submit(existingIntent, dispatch, authorize), result);
  assert.equal(calls, 1);
});

test('retains exact fingerprint scope and only opaque intent and result data', async t => {
  const { path, open } = await fixture(t);
  const first = open();
  const replay = open();
  let calls = 0;
  const dispatch = async () => { calls++; return result; };

  await first.submit(existingIntent, dispatch, authorize);
  assert.deepEqual(await replay.submit({
    ...existingIntent,
    idempotencyKey: existingIntent.idempotencyKey.toUpperCase(),
    body: Object.fromEntries(Object.entries(existingIntent.body).reverse()),
  }, dispatch, authorize), result);
  for (const change of [
    { actorId: 10 }, { clientId: 5 }, { accountId: 6 }, { command: 'withdrawal' },
    { body: { ...existingIntent.body, transactionAmount: '90071992547409.94' } },
    { body: { ...existingIntent.body, transactionAmount: '90071992547409.930' } },
  ]) {
    await assert.rejects(replay.submit({ ...existingIntent, ...change }, dispatch, authorize), /different intent/);
  }
  assert.equal(calls, 1);
  await replay.submit({ ...existingIntent, bank: 'second-bank', tenant: 'second-tenant' }, dispatch, authorize);
  assert.equal(calls, 2);

  const inspection = new DatabaseSync(path, { readOnly: true });
  const rows = inspection.prepare('SELECT * FROM savings_intents').all();
  inspection.close();
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.deepEqual(Object.keys(row).sort(), [
      'account_fingerprint', 'bank_scope', 'command_id', 'intent_key', 'request_fingerprint', 'resource_id', 'state',
    ]);
    const stored = JSON.stringify(row);
    for (const data of [existingIntent.bank, existingIntent.tenant, existingIntent.idempotencyKey, ...Object.values(existingIntent.body)]) {
      assert.equal(stored.includes(data), false);
    }
  }
  assert.throws(() => openSavingsIntents(path, 'BC'.repeat(32)), /does not match/);
});

test('an interrupted pre-dispatch claim survives process exit and locks a new key', async t => {
  const { path, open } = await fixture(t);
  const moduleUrl = new URL('./savings-intents.mjs', import.meta.url).href;
  const exited = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import { openSavingsIntents } from ${JSON.stringify(moduleUrl)};
    const [path, secret, intent] = process.argv.slice(1);
    const store = openSavingsIntents(path, secret);
    await store.submit(JSON.parse(intent), () => process.exit(0));
  `, path, secret, JSON.stringify(existingIntent)], { encoding: 'utf8' });
  assert.equal(exited.status, 0, exited.stderr);

  const restarted = open();
  const dispatch = () => assert.fail('restart must not dispatch an unresolved intent');
  await assert.rejects(restarted.submit(existingIntent, dispatch, authorize), /requires reconciliation/);
  await assert.rejects(restarted.submit({ ...existingIntent, idempotencyKey: secondKey }, dispatch, authorize), /unresolved savings intent/);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/report-native-api-coverage.mjs', import.meta.url));

async function report(t, paths) {
  const directory = await mkdtemp(join(tmpdir(), 'fineract-coverage-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const snapshot = join(directory, 'snapshot.json');
  await writeFile(snapshot, JSON.stringify({ openapi: '3.0.3', info: { version: '1.16.1' }, paths }));
  const result = spawnSync(process.execPath, [script, snapshot], { encoding: 'utf8' });
  assert.equal(result.stderr, '');
  return { status: result.status, report: JSON.parse(result.stdout) };
}

test('matches scoped Fineract v1 routes and retains distinct savings commands', async t => {
  const postPath = '/v1/savingsaccounts/{savingsId}/transactions';
  const { status, report: coverage } = await report(t, {
    '/v1/clients': { get: {} },
    '/v1/clients/{nativeClientId}': { get: {} },
    '/v1/clients/{nativeClientId}/accounts': { get: {} },
    '/savingsaccounts/{savingsId}': { get: {} },
    '/fineract-provider/api/v1/loans/{loanId}': { get: {} },
    '/api/v1/savingsaccounts/{savingsId}/transactions/template': { get: {} },
    [postPath]: { post: {}, get: {} },
  });

  assert.equal(status, 0);
  assert.deepEqual(coverage.registeredOperationsMissingFromSnapshot, []);
  assert.deepEqual(coverage.totals, {
    nativeOperations: 8,
    mappedOperations: 7,
    unmappedOperations: 1,
    registeredBindings: 8,
    mappedBindings: 8,
    mappedCommandBindings: 2,
  });
  const postingOperation = coverage.operations.find(({ path, method }) => path === postPath && method === 'POST');
  assert.deepEqual(postingOperation.v4Bindings.map(({ command }) => command), ['deposit', 'withdrawal']);
});

test('leaves other versions and unrelated prefixes unmatched', async t => {
  const { status, report: coverage } = await report(t, {
    '/v2/clients': { get: {} },
    '/v10/clients': { get: {} },
    '/fineract-provider/api/v2/clients': { get: {} },
    '/unrelated/api/v1/clients': { get: {} },
    '/v1/other/clients': { get: {} },
  });

  assert.equal(status, 1);
  assert.equal(coverage.totals.mappedOperations, 0);
  assert.equal(coverage.totals.mappedBindings, 0);
  assert.equal(coverage.registeredOperationsMissingFromSnapshot.includes('GET /clients'), true);
});
